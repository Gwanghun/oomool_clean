'use client'

import { motion } from 'framer-motion'
import type { Participant, Zone, Assignment } from '@/types'
import { useRef } from 'react'

interface Props {
  participants: Participant[]
  zones: Zone[]
  assignments: Assignment[]
  isHost?: boolean
  onReset?: () => void
}

export default function ResultScreen({ participants, zones, assignments, isHost, onReset }: Props) {
  const resultRef = useRef<HTMLDivElement>(null)

  const rows = assignments.map((a) => ({
    participant: participants.find((p) => p.id === a.participant_id),
    zone: zones.find((z) => z.id === a.zone_id),
  })).filter((r) => r.participant && r.zone)

  async function handleSaveImage() {
    // html2canvas 없이 간단히 텍스트 복사로 대체
    const text = rows.map((r) => `${r.participant!.nickname} → ${r.zone!.name}`).join('\n')
    await navigator.clipboard.writeText(text)
    alert('결과가 클립보드에 복사되었습니다!')
  }

  return (
    <div className="space-y-4">
      <div className="text-center">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', bounce: 0.5 }}
          className="text-5xl mb-2"
        >
          🎊
        </motion.div>
        <h2 className="text-white text-2xl font-bold">청소 구역 배정 완료!</h2>
        <p className="text-gray-400 text-sm mt-1">이번 달 청소 담당자가 결정되었습니다</p>
      </div>

      <div ref={resultRef} className="bg-white/5 border border-white/10 rounded-2xl p-5 space-y-3">
        {rows.map((r, i) => (
          <motion.div
            key={r.participant!.id}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.1 }}
            className="flex items-center justify-between bg-white/5 rounded-xl px-4 py-3"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white"
                style={{ backgroundColor: r.participant!.avatar_color }}>
                {r.participant!.nickname[0]}
              </div>
              <span className="text-white font-medium">{r.participant!.nickname}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-gray-500">→</span>
              <span className="bg-indigo-600/40 text-indigo-200 rounded-lg px-3 py-1 text-sm font-medium">
                {r.zone!.name}
              </span>
            </div>
          </motion.div>
        ))}
      </div>

      <button
        onClick={handleSaveImage}
        className="w-full bg-white/10 hover:bg-white/20 text-white font-medium py-3 rounded-xl transition text-sm"
      >
        결과 복사하기 📋
      </button>

      {isHost && onReset && (
        <button
          onClick={onReset}
          className="w-full bg-red-600/20 hover:bg-red-600/40 border border-red-500/30 hover:border-red-500/60 text-red-300 font-medium py-3 rounded-xl transition text-sm"
        >
          다시하기 🔄
        </button>
      )}
    </div>
  )
}
