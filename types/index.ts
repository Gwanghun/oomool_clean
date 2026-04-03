export type RoomStatus = 'waiting' | 'playing' | 'done'

export interface Room {
  id: string
  code: string
  month: string
  host_nickname: string
  status: RoomStatus
  ladder_data: LadderData | null
  created_at: string
}

export interface Participant {
  id: string
  room_id: string
  nickname: string
  avatar_color: string
  is_host: boolean
  joined_at: string
  slot: number | null
  gender: 'male' | 'female' | null
}

export interface Zone {
  id: string
  room_id: string
  name: string
  order: number
  created_at: string
  is_restricted: boolean
}

export interface Assignment {
  id: string
  room_id: string
  participant_id: string
  zone_id: string
  created_at: string
}

// 사다리 구조
export interface LadderData {
  columns: number        // 참여자 수
  rows: number           // 사다리 세로 칸 수
  horizontals: {         // 가로줄 목록
    row: number
    col: number          // col ~ col+1 사이 가로줄
  }[]
  result: number[]       // result[col] = 배정된 구역 인덱스
}

// UI용 합성 타입
export interface RoomWithDetails extends Room {
  participants: Participant[]
  zones: Zone[]
  assignments: (Assignment & {
    participant: Participant
    zone: Zone
  })[]
}
