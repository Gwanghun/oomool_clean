import { LadderData } from '@/types'

/**
 * 사다리 구조를 랜덤으로 생성합니다.
 * @param columns 참여자 수 (열 수)
 * @param rows    세로 칸 수 (기본 10)
 */
export function generateLadder(columns: number, rows: number = 12): LadderData {
  const horizontals: LadderData['horizontals'] = []

  for (let row = 0; row < rows; row++) {
    // 각 행에서 겹치지 않게 가로줄 배치
    const usedCols = new Set<number>()
    for (let col = 0; col < columns - 1; col++) {
      if (!usedCols.has(col) && !usedCols.has(col + 1) && Math.random() < 0.78) {
        horizontals.push({ row, col })
        usedCols.add(col)
        usedCols.add(col + 1)
      }
    }
  }

  // 결과 계산: 각 열에서 출발해 최종 도착 열 계산
  const result: number[] = []
  for (let startCol = 0; startCol < columns; startCol++) {
    let col = startCol
    for (let row = 0; row < rows; row++) {
      const right = horizontals.find((h) => h.row === row && h.col === col)
      const left = horizontals.find((h) => h.row === row && h.col === col - 1)
      if (right) col += 1
      else if (left) col -= 1
    }
    result.push(col)
  }

  return { columns, rows, horizontals, result }
}

/**
 * 특정 열(startCol)의 사다리 경로를 반환합니다.
 * 반환값: [{ col, row }] — 위에서 아래로 이동하는 좌표 목록
 */
export function tracePath(
  data: LadderData,
  startCol: number
): { col: number; row: number }[] {
  const path: { col: number; row: number }[] = [{ col: startCol, row: -1 }]
  let col = startCol

  for (let row = 0; row < data.rows; row++) {
    path.push({ col, row })
    const right = data.horizontals.find((h) => h.row === row && h.col === col)
    const left = data.horizontals.find((h) => h.row === row && h.col === col - 1)
    if (right) {
      col += 1
      // 가로 이동: 같은 행에서 열만 바뀐 중간 좌표 추가 (대각선 방지)
      path.push({ col, row })
    } else if (left) {
      col -= 1
      path.push({ col, row })
    }
  }

  path.push({ col, row: data.rows })
  return path
}
