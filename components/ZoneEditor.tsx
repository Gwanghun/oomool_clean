'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Zone } from '@/types'

interface Props {
  roomId: string
  zones: Zone[]
  onClose: () => void
}

export default function ZoneEditor({ roomId, zones, onClose }: Props) {
  const [names, setNames] = useState<string[]>(zones.map((z) => z.name))
  const [saving, setSaving] = useState(false)

  async function handleSave() {
    setSaving(true)
    // 기존 구역 삭제 후 재삽입
    await supabase.from('zones').delete().eq('room_id', roomId)
    await supabase.from('zones').insert(
      names.filter((n) => n.trim()).map((name, i) => ({
        room_id: roomId,
        name: name.trim(),
        order: i,
        is_restricted: name.trim().includes('밀대'),
      }))
    )
    setSaving(false)
    onClose()
  }

  function addZone() {
    if (names.length >= 12) return
    setNames([...names, ''])
  }

  function removeZone(i: number) {
    if (names.length <= 1) return
    setNames(names.filter((_, idx) => idx !== i))
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur flex items-center justify-center z-50 px-4">
      <div className="w-full max-w-sm bg-[#1a1a2e] border border-white/10 rounded-2xl p-6 shadow-2xl">
        <h2 className="text-white font-bold text-lg mb-4">청소 구역 편집</h2>
        <div className="space-y-2 mb-4 max-h-72 overflow-y-auto">
          {names.map((name, i) => (
            <div key={i} className="flex gap-2">
              <input
                value={name}
                onChange={(e) => {
                  const next = [...names]; next[i] = e.target.value; setNames(next)
                }}
                placeholder={`구역 ${i + 1}`}
                className="flex-1 bg-white/10 border border-white/20 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-indigo-500"
              />
              <button onClick={() => removeZone(i)}
                className="text-gray-500 hover:text-red-400 text-lg px-2">×</button>
            </div>
          ))}
        </div>
        <button onClick={addZone}
          className="w-full border border-dashed border-white/20 text-gray-400 hover:text-white rounded-xl py-2 text-sm mb-4 transition">
          + 구역 추가
        </button>
        <div className="flex gap-3">
          <button onClick={onClose}
            className="flex-1 bg-white/10 hover:bg-white/20 text-white rounded-xl py-2.5 text-sm font-medium transition">
            취소
          </button>
          <button onClick={handleSave} disabled={saving}
            className="flex-1 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl py-2.5 text-sm font-bold transition">
            {saving ? '저장 중...' : '저장'}
          </button>
        </div>
      </div>
    </div>
  )
}
