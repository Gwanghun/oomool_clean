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

/** 겹치지 않는 색상 팔레트 (14색) */
const COLOR_PALETTE = [
  '#6366f1', '#f59e0b', '#10b981', '#ef4444',
  '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6',
  '#f97316', '#84cc16', '#06b6d4', '#a855f7',
  '#f43f5e', '#22c55e',
]

/** 방에서 아직 사용되지 않은 색상 반환 */
async function pickColor(roomId: string): Promise<string> {
  const { data } = await supabase
    .from('participants')
    .select('avatar_color')
    .eq('room_id', roomId)

  const used = new Set((data ?? []).map((p) => p.avatar_color))
  const available = COLOR_PALETTE.filter((c) => !used.has(c))
  if (available.length > 0) return available[0]
  // 팔레트 소진(14명 초과) 시 순환
  return COLOR_PALETTE[(data?.length ?? 0) % COLOR_PALETTE.length]
}

/** 구역 이름으로 제한 구역 여부 판단 (밀대 계열) */
function isRestrictedZone(name: string): boolean {
  return name.includes('밀대')
}

/** 방 생성 */
export async function createRoom(
  hostNickname: string,
  gender: 'male' | 'female',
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

  const color = await pickColor(room.id)

  const { data: participant, error: partError } = await supabase
    .from('participants')
    .insert({ room_id: room.id, nickname: hostNickname, avatar_color: color, is_host: true, gender })
    .select()
    .single()

  if (partError) throw partError

  const zoneNames = customZones ?? DEFAULT_ZONES
  await supabase.from('zones').insert(
    zoneNames.map((name, i) => ({
      room_id: room.id,
      name,
      order: i,
      is_restricted: isRestrictedZone(name),
    }))
  )

  return { room, participant }
}

/** 코드로 방 입장 */
export async function joinRoom(
  code: string,
  nickname: string,
  gender: 'male' | 'female'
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

  const color = await pickColor(room.id)

  const { data: participant, error: partError } = await supabase
    .from('participants')
    .insert({ room_id: room.id, nickname, avatar_color: color, is_host: false, gender })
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

/** 결과 저장 — 남성 참여자는 제한 구역(밀대) 배정 제외 */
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
  const result: number[] = [...room.ladder_data.result]

  // 성별 제약: 남성 → 제한 구역 배정 제외
  const restrictedZoneIdxs = new Set(
    zones.map((z, i) => (z.is_restricted ? i : -1)).filter(i => i >= 0)
  )

  if (restrictedZoneIdxs.size > 0) {
    // 남성이 제한 구역에 배정됐을 때 여성과 swap
    const femaleNonRestricted = sorted
      .map((p, i) => ({ i, gender: p.gender }))
      .filter(({ i, gender }) => gender !== 'male' && !restrictedZoneIdxs.has(result[i]))

    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i].gender === 'male' && restrictedZoneIdxs.has(result[i])) {
        const candidate = femaleNonRestricted.pop()
        if (candidate) {
          ;[result[i], result[candidate.i]] = [result[candidate.i], result[i]]
        }
        // candidate가 없으면(여성 수 부족) 어쩔 수 없이 그대로 배정
      }
    }
  }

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
