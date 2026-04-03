'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createRoom, joinRoom, DEFAULT_ZONES } from '@/lib/room'

export default function HomePage() {
  const router = useRouter()
  const [tab, setTab] = useState<'create' | 'join'>('create')
  const [nickname, setNickname] = useState('')
  const [gender, setGender] = useState<'male' | 'female' | null>(null)
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [zones, setZones] = useState<string[]>([...DEFAULT_ZONES])
  const [newZone, setNewZone] = useState('')

  function updateZone(i: number, value: string) {
    const next = [...zones]
    next[i] = value
    setZones(next)
  }

  function removeZone(i: number) {
    setZones(zones.filter((_, idx) => idx !== i))
  }

  function addZone() {
    const name = newZone.trim()
    if (!name || zones.length >= 20) return
    setZones([...zones, name])
    setNewZone('')
  }

  async function handleCreate() {
    if (!nickname.trim()) return setError('닉네임을 입력해주세요.')
    if (!gender) return setError('성별을 선택해주세요.')
    const validZones = zones.map(z => z.trim()).filter(Boolean)
    if (validZones.length === 0) return setError('청소 구역을 하나 이상 입력해주세요.')
    setLoading(true)
    setError('')
    try {
      const { room, participant } = await createRoom(nickname.trim(), gender, validZones)
      sessionStorage.setItem('participantId', participant.id)
      sessionStorage.setItem('nickname', participant.nickname)
      router.push(`/room/${room.code}`)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '방 생성에 실패했습니다.')
    } finally {
      setLoading(false)
    }
  }

  async function handleJoin() {
    if (!nickname.trim()) return setError('닉네임을 입력해주세요.')
    if (!gender) return setError('성별을 선택해주세요.')
    if (!code.trim()) return setError('입장 코드를 입력해주세요.')
    setLoading(true)
    setError('')
    try {
      const { room, participant } = await joinRoom(code.trim(), nickname.trim(), gender)
      sessionStorage.setItem('participantId', participant.id)
      sessionStorage.setItem('nickname', participant.nickname)
      router.push(`/room/${room.code}`)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '입장에 실패했습니다.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex-1 flex flex-col items-center justify-center px-4 py-10">
      {/* 헤더 */}
      <div className="text-center mb-8">
        <div className="text-6xl mb-3">🧹</div>
        <h1 className="text-3xl font-bold text-white mb-2">청소 당번 뽑기</h1>
        <p className="text-gray-400 text-sm">사다리타기로 공정하게 청소 구역을 배정해요</p>
      </div>

      {/* 카드 */}
      <div className="w-full max-w-sm bg-white/5 border border-white/10 rounded-2xl p-6 backdrop-blur">
        {/* 탭 */}
        <div className="flex rounded-xl bg-white/5 p-1 mb-6">
          {(['create', 'join'] as const).map((t) => (
            <button
              key={t}
              onClick={() => { setTab(t); setError('') }}
              className={`flex-1 py-2 rounded-lg text-sm font-medium transition-all ${
                tab === t ? 'bg-indigo-600 text-white shadow' : 'text-gray-400 hover:text-white'
              }`}
            >
              {t === 'create' ? '방 만들기' : '방 입장'}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          {/* 닉네임 */}
          <div>
            <label className="text-xs text-gray-400 mb-1 block">닉네임</label>
            <input
              type="text"
              placeholder="이름을 입력하세요"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (tab === 'create' ? handleCreate() : handleJoin())}
              maxLength={10}
              className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition"
            />
          </div>

          {/* 성별 선택 */}
          <div>
            <label className="text-xs text-gray-400 mb-1 block">
              성별
              <span className="ml-1.5 text-gray-600 text-xs">(남성은 밀대 배정에서 제외됩니다)</span>
            </label>
            <div className="flex gap-2">
              {(['female', 'male'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-all border ${
                    gender === g
                      ? g === 'female'
                        ? 'bg-pink-600/80 border-pink-400 text-white'
                        : 'bg-blue-600/80 border-blue-400 text-white'
                      : 'bg-white/5 border-white/15 text-gray-400 hover:text-white hover:border-white/30'
                  }`}
                >
                  {g === 'female' ? '여성' : '남성'}
                </button>
              ))}
            </div>
          </div>

          {/* 입장 코드 */}
          {tab === 'join' && (
            <div>
              <label className="text-xs text-gray-400 mb-1 block">입장 코드</label>
              <input
                type="text"
                placeholder="6자리 코드 입력"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
                maxLength={6}
                className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-3 text-white placeholder-gray-500 focus:outline-none focus:border-indigo-500 transition tracking-widest font-mono text-lg text-center"
              />
            </div>
          )}

          {/* 청소 구역 설정 (방 만들기 전용) */}
          {tab === 'create' && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs text-gray-400">
                  청소 구역
                  <span className="ml-1.5 text-gray-600">{zones.filter(z => z.trim()).length}개</span>
                </label>
                <button
                  onClick={() => setZones([...DEFAULT_ZONES])}
                  className="text-xs text-gray-600 hover:text-gray-400 transition"
                >
                  초기화
                </button>
              </div>

              {/* 구역 목록 */}
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5 mb-2">
                {zones.map((z, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <span className="text-gray-600 text-xs w-4 text-right flex-shrink-0">{i + 1}</span>
                    <input
                      value={z}
                      onChange={(e) => updateZone(i, e.target.value)}
                      className="flex-1 bg-white/10 border border-white/15 rounded-lg px-3 py-1.5 text-white text-sm focus:outline-none focus:border-indigo-500 transition min-w-0"
                    />
                    <button
                      onClick={() => removeZone(i)}
                      className="text-gray-600 hover:text-red-400 transition text-lg leading-none w-6 flex-shrink-0"
                    >×</button>
                  </div>
                ))}
              </div>

              {/* 구역 추가 입력 */}
              <div className="flex gap-2">
                <input
                  value={newZone}
                  onChange={(e) => setNewZone(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addZone()}
                  placeholder="새 구역 이름 입력 후 Enter"
                  disabled={zones.length >= 20}
                  className="flex-1 bg-white/5 border border-dashed border-white/20 rounded-lg px-3 py-1.5 text-white text-sm focus:outline-none focus:border-indigo-400 placeholder-gray-600 disabled:opacity-40 transition"
                />
                <button
                  onClick={addZone}
                  disabled={zones.length >= 20 || !newZone.trim()}
                  className="text-sm font-medium px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg disabled:opacity-30 transition flex-shrink-0"
                >
                  추가
                </button>
              </div>
              {zones.length >= 20 && (
                <p className="text-xs text-gray-600 mt-1">최대 20개까지 추가할 수 있습니다.</p>
              )}
            </div>
          )}

          {error && (
            <p className="text-red-400 text-sm text-center">{error}</p>
          )}

          <button
            onClick={tab === 'create' ? handleCreate : handleJoin}
            disabled={loading}
            className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold py-3 rounded-xl transition"
          >
            {loading ? '처리 중...' : tab === 'create' ? '방 만들기' : '입장하기'}
          </button>
        </div>
      </div>

      <p className="text-gray-600 text-xs mt-6">
        방을 만들면 6자리 코드가 생성됩니다. 동료에게 공유하세요!
      </p>
    </main>
  )
}
