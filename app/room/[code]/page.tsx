'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import { supabase } from '@/lib/supabase'
import { startGame, saveAssignments } from '@/lib/room'
import { resumeAudio, startBGM } from '@/lib/sounds'
import type { Room, Participant, Zone, Assignment } from '@/types'
import type { RealtimeChannel } from '@supabase/supabase-js'
import LadderCanvas from '@/components/LadderCanvas'
import ResultScreen from '@/components/ResultScreen'
import ZoneEditor from '@/components/ZoneEditor'

const EMOJI_LIST = ['😱', '🙏', '😂', '💀', '🔥', '🥲']

interface FloatingEmoji {
  id: string
  emoji: string
  x: number  // vw 기준 %
}

export default function RoomPage() {
  const { code } = useParams<{ code: string }>()
  const router = useRouter()

  const [room, setRoom] = useState<Room | null>(null)
  const [participants, setParticipants] = useState<Participant[]>([])
  const [zones, setZones] = useState<Zone[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [myId, setMyId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [showZoneEditor, setShowZoneEditor] = useState(false)
  const [animationStarted, setAnimationStarted] = useState(false)
  const [revealResults, setRevealResults] = useState(false)
  const [floatingEmojis, setFloatingEmojis] = useState<FloatingEmoji[]>([])

  const channelRef = useRef<RealtimeChannel | null>(null)

  const myParticipant = participants.find(p => p.id === myId)
  const isHost = myParticipant?.is_host ?? false

  const loadRoom = useCallback(async () => {
    const { data: roomData } = await supabase
      .from('rooms')
      .select()
      .eq('code', code)
      .single()

    if (!roomData) { router.push('/'); return }
    setRoom(roomData)

    const [{ data: parts }, { data: zoneData }, { data: assigns }] = await Promise.all([
      supabase.from('participants').select().eq('room_id', roomData.id).order('joined_at'),
      supabase.from('zones').select().eq('room_id', roomData.id).order('order'),
      supabase.from('assignments').select().eq('room_id', roomData.id),
    ])
    setParticipants(parts ?? [])
    setZones(zoneData ?? [])
    setAssignments(assigns ?? [])
    setLoading(false)
  }, [code, router])

  useEffect(() => {
    const id = sessionStorage.getItem('participantId')
    if (!id) { router.push('/'); return }
    setMyId(id)
    loadRoom()
  }, [loadRoom, router])

  // 사다리 애니메이션 없이 완료 방에 입장한 경우(늦게 입장, 새로고침) 바로 결과 공개
  useEffect(() => {
    if (room?.status === 'done' && !animationStarted) {
      setRevealResults(true)
    }
  }, [room?.status, animationStarted])

  // 방이 waiting으로 돌아오면(다시하기) 로컬 state 초기화
  useEffect(() => {
    if (room?.status === 'waiting') {
      setAnimationStarted(false)
      setRevealResults(false)
    }
  }, [room?.status])

  // Realtime 구독 — room.id가 확정된 후에만 생성
  useEffect(() => {
    if (!room?.id) return

    const ch = supabase
      .channel(`room:${room.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'participants', filter: `room_id=eq.${room.id}` },
        () => loadRoom())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${room.id}` },
        (payload) => setRoom(payload.new as Room))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'assignments', filter: `room_id=eq.${room.id}` },
        () => loadRoom())
      // 방장 → 전원에게 사다리 시작 신호
      .on('broadcast', { event: 'ladder_start' }, () => {
        setAnimationStarted(true)
      })
      // 이모지 리액션 수신
      .on('broadcast', { event: 'emoji_react' }, (payload) => {
        const id = Math.random().toString(36).slice(2)
        setFloatingEmojis(prev => [...prev, { id, emoji: payload.payload.emoji, x: payload.payload.x }])
        setTimeout(() => setFloatingEmojis(prev => prev.filter(e => e.id !== id)), 2500)
      })
      .subscribe()

    channelRef.current = ch
    return () => {
      supabase.removeChannel(ch)
      channelRef.current = null
    }
  // loadRoom은 안정적이므로 room.id 변경 시에만 재구독
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.id])

  async function handleStart() {
    if (!room) return
    await startGame(room.id)
  }

  async function handleReset() {
    if (!room) return
    // 배정 결과 삭제
    await supabase.from('assignments').delete().eq('room_id', room.id)
    // 참여자 슬롯 초기화
    await supabase.from('participants').update({ slot: null }).eq('room_id', room.id)
    // 방 상태 초기화
    await supabase.from('rooms').update({ status: 'waiting', ladder_data: null }).eq('id', room.id)
  }

  async function handleSaveAssignments() {
    if (!room) return
    await saveAssignments(room.id, participants, zones)
  }

  /** 방장이 누르면 브로드캐스트 → 전원 동시 애니메이션 시작 */
  async function handleTriggerAnimation() {
    if (!channelRef.current) return
    resumeAudio()
    startBGM()  // 유저 제스처 직후 BGM 시작 (autoplay 허용)
    // 방장 자신은 자기 broadcast를 수신하지 못하므로 직접 세팅
    setAnimationStarted(true)
    await channelRef.current.send({
      type: 'broadcast',
      event: 'ladder_start',
      payload: {},
    })
  }

  async function handlePickSlot(num: number) {
    if (!myId) return
    resumeAudio() // 인터랙션 시 AudioContext 활성화
    const newSlot = myParticipant?.slot === num ? null : num
    await supabase
      .from('participants')
      .update({ slot: newSlot })
      .eq('id', myId)
  }

  async function handleSendEmoji(emoji: string) {
    const x = Math.random() * 70 + 10 // 10~80% vw
    const id = Math.random().toString(36).slice(2)
    // 자신의 이모지 즉시 표시 (sender는 자신의 broadcast를 수신 못 함)
    setFloatingEmojis(prev => [...prev, { id, emoji, x }])
    setTimeout(() => setFloatingEmojis(prev => prev.filter(e => e.id !== id)), 2500)
    if (channelRef.current) {
      await channelRef.current.send({ type: 'broadcast', event: 'emoji_react', payload: { emoji, x } })
    }
  }

  async function handleAddTestParticipant() {
    if (!room) return
    const idx = participants.length + 1
    const COLORS = ['#f59e0b', '#10b981', '#ef4444', '#3b82f6', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316']
    const color = COLORS[(idx - 1) % COLORS.length]
    await supabase.from('participants').insert({
      room_id: room.id,
      nickname: `테스터${idx}`,
      avatar_color: color,
      is_host: false,
    })
  }

  const slotSortedParticipants = [...participants].sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99))
  const pickedCount = participants.filter(p => p.slot != null).length

  if (loading) return (
    <div className="flex-1 flex items-center justify-center text-gray-400">
      <div className="text-center">
        <div className="text-4xl mb-3 animate-spin">🧹</div>
        <p>불러오는 중...</p>
      </div>
    </div>
  )

  if (!room) return null

  return (
    <main className="flex-1 min-h-0 overflow-y-auto flex flex-col max-w-3xl mx-auto w-full px-4 py-3">
      {/* 방 정보 헤더 */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-white font-bold text-xl">🧹 {room.month} 청소 당번</h1>
          <p className="text-gray-400 text-sm mt-0.5">
            입장 코드:{' '}
            <span className="font-mono font-bold text-indigo-400 tracking-widest">{room.code}</span>
          </p>
        </div>
        <span className={`px-3 py-1 rounded-full text-xs font-medium ${
          room.status === 'waiting' ? 'bg-yellow-500/20 text-yellow-300' :
          room.status === 'playing' ? 'bg-green-500/20 text-green-300' :
          'bg-gray-500/20 text-gray-400'
        }`}>
          {room.status === 'waiting' ? '대기 중' : room.status === 'playing' ? '진행 중' : '완료'}
        </span>
      </div>

      {/* 대기실 */}
      {room.status === 'waiting' && (
        <div className="space-y-4">
          {/* 참여자 목록 */}
          <section className="bg-white/5 border border-white/10 rounded-2xl p-5">
            <h2 className="text-sm text-gray-400 mb-3">참여자 ({participants.length}명)</h2>
            <div className="flex flex-wrap gap-2">
              {participants.map((p) => (
                <div key={p.id} className="flex items-center gap-2 bg-white/10 rounded-xl px-3 py-2">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                    style={{ backgroundColor: p.avatar_color }}>
                    {p.slot ?? '?'}
                  </div>
                  <span className="text-white text-sm font-medium">{p.nickname}</span>
                  {p.is_host && <span className="text-xs text-yellow-400">방장</span>}
                  {p.id === myId && <span className="text-xs text-indigo-400">나</span>}
                </div>
              ))}
            </div>
          </section>

          {/* 번호 선택 */}
          <section className="bg-white/5 border border-white/10 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm text-gray-400">번호 선택</h2>
              <span className="text-xs text-gray-600">{pickedCount}/{participants.length}명 선택</span>
            </div>

            {participants.length < 2 ? (
              <p className="text-gray-600 text-sm text-center py-4">참여자가 2명 이상이어야 번호를 선택할 수 있어요</p>
            ) : (
              <>
                <div className="grid grid-cols-5 gap-2">
                  {Array.from({ length: participants.length }, (_, i) => i + 1).map((num) => {
                    const owner = participants.find(p => p.slot === num)
                    const isMySlot = owner?.id === myId
                    const isTaken = !!owner && !isMySlot
                    return (
                      <button
                        key={num}
                        onClick={() => !isTaken && handlePickSlot(num)}
                        disabled={isTaken}
                        className={`rounded-xl py-3 flex flex-col items-center justify-center gap-0.5 transition select-none
                          ${isMySlot
                            ? 'bg-indigo-600 border-2 border-indigo-400 text-white shadow-lg shadow-indigo-900/40'
                            : isTaken
                            ? 'bg-white/5 border border-white/10 cursor-not-allowed'
                            : 'bg-white/5 border border-white/15 hover:border-indigo-400/50 hover:bg-indigo-600/10 text-white cursor-pointer'
                          }`}
                      >
                        <span className={`text-2xl font-bold leading-none ${isTaken && !isMySlot ? 'text-gray-500' : ''}`}>{num}</span>
                        {owner ? (
                          <span className="text-xs truncate w-full text-center px-1 leading-tight mt-0.5"
                            style={{ color: isMySlot ? 'rgba(255,255,255,0.75)' : owner.avatar_color }}>
                            {owner.nickname}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-700 leading-tight mt-0.5">선택 가능</span>
                        )}
                      </button>
                    )
                  })}
                </div>
                <p className="text-center text-sm mt-4">
                  {myParticipant?.slot != null ? (
                    <span className="text-indigo-300">
                      <strong className="text-indigo-200">{myParticipant.slot}번</strong> 선택 완료
                      <span className="text-gray-600 ml-2">— 다시 클릭하면 취소</span>
                    </span>
                  ) : (
                    <span className="text-gray-500">원하는 번호를 선택하세요</span>
                  )}
                </p>
              </>
            )}
          </section>

          {/* 청소 구역 */}
          <section className="bg-white/5 border border-white/10 rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm text-gray-400">청소 구역 ({zones.length}개)</h2>
              {isHost && (
                <button onClick={() => setShowZoneEditor(true)}
                  className="text-xs text-indigo-400 hover:text-indigo-300 transition">편집</button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {zones.map((z) => (
                <span key={z.id} className="bg-indigo-600/30 text-indigo-200 rounded-lg px-3 py-1 text-sm">{z.name}</span>
              ))}
            </div>
          </section>

          {isHost && (
            <button
              onClick={handleStart}
              disabled={participants.length < 2}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-bold py-4 rounded-2xl text-lg transition"
            >
              {pickedCount < participants.length
                ? `사다리 시작! 🎲 (${participants.length - pickedCount}명 미선택 — 자동 배정)`
                : '사다리 시작! 🎲'}
            </button>
          )}
          {!isHost && (
            <p className="text-center text-gray-400 text-sm">방장이 게임을 시작할 때까지 기다려주세요...</p>
          )}

          {/* 개발용 테스트 버튼 */}
          {process.env.NODE_ENV === 'development' && isHost && (
            <div className="border border-dashed border-orange-500/30 rounded-2xl p-4">
              <p className="text-orange-400/60 text-xs mb-3 text-center font-mono">[ DEV ] 테스트용</p>
              <button
                onClick={handleAddTestParticipant}
                className="w-full border border-orange-500/40 hover:border-orange-400/70 text-orange-300/70 hover:text-orange-300 text-sm py-2.5 rounded-xl transition font-medium"
              >
                + 가짜 참여자 추가 ({participants.length}명)
              </button>
            </div>
          )}
        </div>
      )}

      {/* 사다리 진행 — playing 중이거나, done이지만 결과를 아직 공개 안 한 경우 */}
      {(room.status === 'playing' || (room.status === 'done' && !revealResults)) && room.ladder_data && (
        <div className="flex flex-col items-center gap-6">
          <LadderCanvas
            ladderData={room.ladder_data}
            participants={slotSortedParticipants}
            zones={zones}
            isHost={isHost}
            started={animationStarted}
            onComplete={handleSaveAssignments}
          />

          {/* 애니메이션 완료 후 결과 보기 버튼 */}
          {room.status === 'done' && !revealResults && (
            <button
              onClick={() => setRevealResults(true)}
              className="bg-green-600 hover:bg-green-500 active:scale-95 text-white font-bold px-10 py-4 rounded-2xl text-xl transition-all shadow-lg shadow-green-900/50"
            >
              결과 보기 🎊
            </button>
          )}

          {/* 방장만 보이는 시작 버튼 */}
          {!animationStarted && room.status === 'playing' && isHost && (
            <button
              onClick={handleTriggerAnimation}
              className="bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-bold px-10 py-4 rounded-2xl text-xl transition-all shadow-lg shadow-indigo-900/50"
            >
              사다리 타기! 🎉
            </button>
          )}

          {/* 참여자 대기 메시지 */}
          {!animationStarted && room.status === 'playing' && !isHost && (
            <p className="text-gray-400 text-sm animate-pulse">방장이 사다리를 시작할 때까지 기다려주세요...</p>
          )}

          {/* 이모지 리액션 버튼 — 애니메이션 중에만 표시 */}
          {animationStarted && room.status === 'playing' && (
            <div className="flex gap-2 justify-center flex-wrap">
              {EMOJI_LIST.map(emoji => (
                <button
                  key={emoji}
                  onClick={() => handleSendEmoji(emoji)}
                  className="text-2xl bg-white/10 hover:bg-white/20 active:scale-75 rounded-2xl px-3 py-2 transition-transform select-none"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 플로팅 이모지 오버레이 */}
      <AnimatePresence>
        {floatingEmojis.map(fe => (
          <motion.div
            key={fe.id}
            initial={{ opacity: 1, y: 0, scale: 0.8 }}
            animate={{ opacity: 0, y: -220, scale: 1.6 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 2.5, ease: 'easeOut' }}
            className="fixed bottom-28 text-4xl pointer-events-none z-50"
            style={{ left: `${fe.x}%` }}
          >
            {fe.emoji}
          </motion.div>
        ))}
      </AnimatePresence>

      {/* 결과 */}
      {room.status === 'done' && revealResults && (
        <ResultScreen
          participants={participants}
          zones={zones}
          assignments={assignments}
          isHost={isHost}
          onReset={handleReset}
        />
      )}

      {/* 구역 편집 모달 */}
      {showZoneEditor && room && (
        <ZoneEditor
          roomId={room.id}
          zones={zones}
          onClose={() => { setShowZoneEditor(false); loadRoom() }}
        />
      )}
    </main>
  )
}
