import { supabase } from './supabase'
import { generateLadder } from './ladder'
import type { Room, Participant, Zone, Assignment } from '@/types'

/** 6자리 랜덤 코드 생성 */
export function generateCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase()
}

/** 현재 년월 반환 (예: "2026-04") */
export function currentMonth(): string {
  return new Date().toISOString().slice(0, 7)
}

export const DEFAULT_ZONES = [
  '청소기1', '청소기2', '청소기3',
  '밀대1', '밀대2', '밀대3',
  '창틀 및 책장', '정문 유리 및 회의실 유리 닦기', '탕비실',
]

/** 방 생성 */
export async function createRoom(
  hostNickname: string,
  customZones?: string[]
): Promise<{ room: Room; participant: Participant }> {
  const code = generateCode()
  const month = currentMonth()

  const { data: room, error: roomError } = await supabase
    .from('rooms')
    .insert({ code, month, host_nickname: hostNickname, status: 'waiting' })
    .select()
    .single()

  if (roomError) throw roomError

  const { data: participant, error: partError } = await supabase
    .from('participants')
    .insert({ room_id: room.id, nickname: hostNickname, avatar_color: randomColor(), is_host: true })
    .select()
    .single()

  if (partError) throw partError

  const zoneNames = customZones ?? DEFAULT_ZONES
  await supabase.from('zones').insert(
    zoneNames.map((name, i) => ({ room_id: room.id, name, order: i }))
  )

  return { room, participant }
}

/** 코드로 방 입장 */
export async function joinRoom(
  code: string,
  nickname: string
): Promise<{ room: Room; participant: Participant }> {
  const { data: room, error: roomError } = await supabase
    .from('rooms')
    .select()
    .eq('code', code.toUpperCase())
    .single()

  if (roomError || !room) throw new Error('방을 찾을 수 없습니다.')
  if (room.status === 'done') throw new Error('이미 종료된 방입니다.')

  // 닉네임 중복 체크
  const { data: existing } = await supabase
    .from('participants')
    .select()
    .eq('room_id', room.id)
    .eq('nickname', nickname)
    .single()

  if (existing) throw new Error('이미 사용 중인 닉네임입니다.')

  const { data: participant, error: partError } = await supabase
    .from('participants')
    .insert({ room_id: room.id, nickname, avatar_color: randomColor(), is_host: false })
    .select()
    .single()

  if (partError) throw partError

  return { room, participant }
}

/** 게임 시작 (방장 전용) — 미선택 슬롯 자동 배정 후 사다리 생성 */
export async function startGame(roomId: string): Promise<void> {
  const { data: participants } = await supabase
    .from('participants')
    .select()
    .eq('room_id', roomId)
    .order('joined_at')

  if (!participants || participants.length === 0) return
  const count = participants.length

  // 슬롯을 아직 선택하지 않은 참여자에게 남은 번호 무작위 배정
  const takenSlots = new Set(
    participants.filter(p => p.slot != null).map(p => p.slot as number)
  )
  const available = Array.from({ length: count }, (_, i) => i + 1)
    .filter(n => !takenSlots.has(n))
  for (let i = available.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[available[i], available[j]] = [available[j], available[i]]
  }

  let ai = 0
  await Promise.all(
    participants
      .filter(p => p.slot == null)
      .map(p => {
        const s = available[ai++]
        p.slot = s
        return supabase.from('participants').update({ slot: s }).eq('id', p.id)
      })
  )

  // 슬롯 순서로 정렬해 사다리 생성
  participants.sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99))
  const ladderData = generateLadder(participants.length)

  await supabase
    .from('rooms')
    .update({ status: 'playing', ladder_data: ladderData })
    .eq('id', roomId)
}

/** 결과 저장 */
export async function saveAssignments(
  roomId: string,
  participants: Participant[],
  zones: Zone[]
): Promise<Assignment[]> {
  const { data: room } = await supabase
    .from('rooms')
    .select('ladder_data')
    .eq('id', roomId)
    .single()

  if (!room?.ladder_data) throw new Error('사다리 데이터가 없습니다.')

  // 슬롯 순서로 정렬 (사다리 열 순서와 일치)
  const sorted = [...participants].sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99))
  const result: number[] = room.ladder_data.result
  const inserts = sorted.map((p, i) => ({
    room_id: roomId,
    participant_id: p.id,
    zone_id: zones[result[i]]?.id ?? zones[0].id,
  }))

  const { data, error } = await supabase
    .from('assignments')
    .insert(inserts)
    .select()

  if (error) throw error

  await supabase.from('rooms').update({ status: 'done' }).eq('id', roomId)

  return data
}

const COLORS = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316']
function randomColor(): string {
  return COLORS[Math.floor(Math.random() * COLORS.length)]
}
