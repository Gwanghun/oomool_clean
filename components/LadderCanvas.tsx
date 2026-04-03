'use client'

import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import type { LadderData, Participant, Zone } from '@/types'
import { tracePath } from '@/lib/ladder'
import { playStep, playPing, playFanfare, stopBGM } from '@/lib/sounds'

interface Props {
  ladderData: LadderData
  participants: Participant[]
  zones: Zone[]
  isHost: boolean
  started: boolean          // 외부에서 제어 — 방장이 버튼 누르면 true
  onComplete: () => void
}

const COL_WIDTH = 80
const ROW_HEIGHT = 28
const PADDING_X = 40
const PADDING_TOP = 28
const PADDING_BOTTOM = 28

export default function LadderCanvas({ ladderData, participants, zones, isHost, started, onComplete }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [phase, setPhase] = useState<'ready' | 'animating' | 'done'>('ready')
  const [revealedPaths, setRevealedPaths] = useState<number[]>([])
  const savedRef = useRef(false)
  const animatingRef = useRef(false)

  const W = PADDING_X * 2 + COL_WIDTH * (ladderData.columns - 1)
  const H = PADDING_TOP + ROW_HEIGHT * ladderData.rows + PADDING_BOTTOM

  const colX = (col: number) => PADDING_X + col * COL_WIDTH
  const rowY = (row: number) => PADDING_TOP + row * ROW_HEIGHT + ROW_HEIGHT / 2

  // 사다리 배경 그리기
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, W, H)

    for (let col = 0; col < ladderData.columns; col++) {
      ctx.beginPath()
      ctx.moveTo(colX(col), PADDING_TOP)
      ctx.lineTo(colX(col), PADDING_TOP + ROW_HEIGHT * ladderData.rows)
      ctx.strokeStyle = 'rgba(255,255,255,0.2)'
      ctx.lineWidth = 2
      ctx.stroke()
    }

    for (const h of ladderData.horizontals) {
      const x1 = colX(h.col)
      const x2 = colX(h.col + 1)
      const y = PADDING_TOP + h.row * ROW_HEIGHT + ROW_HEIGHT / 2
      ctx.beginPath()
      ctx.moveTo(x1, y)
      ctx.lineTo(x2, y)
      ctx.strokeStyle = 'rgba(255,255,255,0.3)'
      ctx.lineWidth = 2
      ctx.stroke()
    }
  }, [ladderData, W, H])

  // started가 true가 되면 애니메이션 시작
  useEffect(() => {
    if (started && phase === 'ready' && !animatingRef.current) {
      animatingRef.current = true
      handleStartAnimation()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started])

  // 완료 시 저장 (방장만)
  useEffect(() => {
    if (phase === 'done' && isHost && !savedRef.current) {
      savedRef.current = true
      onComplete()
    }
  }, [phase, isHost, onComplete])

  async function animatePath(col: number): Promise<void> {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const path = tracePath(ladderData, col)
    const color = participants[col]?.avatar_color ?? '#6366f1'

    for (let i = 0; i < path.length - 1; i++) {
      const from = path[i]
      const to = path[i + 1]

      const x1 = colX(from.col)
      const y1 = from.row < 0 ? PADDING_TOP : from.row >= ladderData.rows ? PADDING_TOP + ROW_HEIGHT * ladderData.rows : rowY(from.row)
      const x2 = colX(to.col)
      const y2 = to.row < 0 ? PADDING_TOP : to.row >= ladderData.rows ? PADDING_TOP + ROW_HEIGHT * ladderData.rows : rowY(to.row)

      const isHorizontal = from.col !== to.col
      await animateLine(ctx, x1, y1, x2, y2, color, isHorizontal)
    }
  }

  function animateLine(
    ctx: CanvasRenderingContext2D,
    x1: number, y1: number, x2: number, y2: number,
    color: string,
    isHorizontal: boolean,
    duration = 130
  ): Promise<void> {
    return new Promise((resolve) => {
      const start = performance.now()
      function draw(now: number) {
        const t = Math.min((now - start) / duration, 1)
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)
        ctx.strokeStyle = color
        ctx.lineWidth = 4
        ctx.lineCap = 'round'
        ctx.stroke()
        if (t < 1) {
          requestAnimationFrame(draw)
        } else {
          playStep(isHorizontal)
          resolve()
        }
      }
      requestAnimationFrame(draw)
    })
  }

  async function handleStartAnimation() {
    setPhase('animating')
    for (let col = 0; col < ladderData.columns; col++) {
      await animatePath(col)
      setRevealedPaths((prev) => [...prev, col])
      playPing()
      await new Promise((r) => setTimeout(r, 180))
    }
    setPhase('done')
    stopBGM()
    playFanfare()
  }

  return (
    <div className="flex flex-col items-center gap-3">
      {/* 참여자 이름 (상단) */}
      <div className="flex" style={{ width: W, paddingLeft: PADDING_X, paddingRight: PADDING_X }}>
        {participants.map((p, i) => (
          <div key={p.id} className="flex flex-col items-center" style={{ width: COL_WIDTH }}>
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white mb-1"
              style={{ backgroundColor: p.avatar_color }}>
              {p.slot ?? p.nickname[0]}
            </div>
            <span className="text-xs text-gray-300 truncate max-w-[72px] text-center">{p.nickname}</span>
            {revealedPaths.includes(i) && (
              <motion.div
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-xs mt-1 font-bold"
                style={{ color: p.avatar_color }}
              >
                ↓
              </motion.div>
            )}
          </div>
        ))}
      </div>

      {/* 캔버스 */}
      <div className="relative">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          className="rounded-xl bg-white/5 border border-white/10"
        />
        {/* 시작 전 사다리 가리기 */}
        {phase === 'ready' && (
          <div
            className="absolute inset-0 rounded-xl flex flex-col items-center justify-center gap-3"
            style={{ background: 'rgba(15,15,26,0.92)', backdropFilter: 'blur(4px)' }}
          >
            <span className="text-5xl">🔒</span>
            <span className="text-gray-500 text-sm font-medium tracking-wide">사다리 공개 전</span>
          </div>
        )}
      </div>

      {/* 구역 이름 (하단) */}
      <div className="flex" style={{ width: W, paddingLeft: PADDING_X, paddingRight: PADDING_X }}>
        {participants.map((_, i) => {
          const zoneIdx = ladderData.result[i]
          const zone = zones[zoneIdx]
          const revealed = revealedPaths.includes(i)
          return (
            <div key={i} className="flex flex-col items-center" style={{ width: COL_WIDTH }}>
              {revealed ? (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-indigo-600/40 border border-indigo-500/50 rounded-lg px-2 py-1 text-center"
                >
                  <span className="text-indigo-200 text-xs font-medium">{zone?.name ?? '?'}</span>
                </motion.div>
              ) : (
                <div className="bg-white/5 border border-white/10 rounded-lg px-2 py-1">
                  <span className="text-gray-600 text-xs">???</span>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* 상태 텍스트 */}
      {phase === 'ready' && (
        <p className="text-gray-500 text-sm animate-pulse">
          {isHost ? '아래 버튼을 눌러 사다리를 시작하세요' : '방장이 사다리를 시작할 때까지 기다려주세요...'}
        </p>
      )}
      {phase === 'animating' && (
        <p className="text-indigo-300 animate-pulse font-medium">사다리 타는 중... 🎲</p>
      )}
      {phase === 'done' && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-green-400 font-bold text-lg"
        >
          배정 완료! 🎊
        </motion.p>
      )}
    </div>
  )
}
