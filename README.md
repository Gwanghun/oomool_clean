# 🧹 청소 당번 뽑기

사다리타기로 팀원들의 청소 구역을 공정하게 배정하는 실시간 웹 앱입니다.

## 주요 기능

- **실시간 대기실** — Supabase Realtime으로 참여자 입장·번호 선택이 즉시 반영
- **사다리타기 애니메이션** — 색상별 경로를 순서대로 애니메이션으로 표시
- **성별 기반 배정** — 남성 참여자는 밀대 계열 구역에서 자동 제외
- **색상 자동 배정** — 14색 팔레트에서 중복 없이 참여자 색상 지정
- **이모지 리액션** — 사다리 진행 중 실시간 이모지 반응 전송
- **다시하기** — 방장이 결과 화면에서 초기화 후 재진행 가능

## 사용 방법

### 1. 방 만들기 (방장)

1. 홈 화면에서 **닉네임**과 **성별**을 선택합니다
2. 청소 구역 목록을 확인·편집합니다 (기본 9개, 최대 20개)
3. **방 만들기** 버튼을 클릭하면 6자리 입장 코드가 생성됩니다
4. 동료들에게 코드를 공유합니다

### 2. 방 입장 (참여자)

1. 홈 화면에서 **방 입장** 탭을 선택합니다
2. **닉네임**과 **성별**을 선택합니다
3. 방장에게 받은 **6자리 코드**를 입력 후 입장합니다

### 3. 번호 선택

- 참여자가 2명 이상이 되면 **번호 선택** 섹션이 활성화됩니다
- 원하는 번호를 클릭해 사다리 출발 위치를 선택합니다
- 번호를 선택하지 않으면 방장이 시작 시 자동으로 배정됩니다

### 4. 사다리 시작 (방장)

1. **사다리 시작! 🎲** 버튼을 클릭합니다
2. 모든 참여자 화면에서 **사다리 타기! 🎉** 버튼이 나타납니다
3. 방장이 버튼을 누르면 전원 화면에서 동시에 사다리 애니메이션이 시작됩니다
4. 애니메이션 중 이모지 버튼으로 리액션을 보낼 수 있습니다

### 5. 결과 확인 및 다시하기

- 애니메이션 완료 후 **결과 보기** 버튼으로 배정 결과를 확인합니다
- **결과 복사하기 📋** 버튼으로 텍스트 형식으로 클립보드에 복사할 수 있습니다
- 방장은 **다시하기 🔄** 버튼으로 초기화 후 재진행할 수 있습니다

---

## 기술 스택

| 분류 | 사용 기술 |
|------|-----------|
| 프레임워크 | Next.js 16 (App Router) |
| 언어 | TypeScript |
| 스타일링 | Tailwind CSS |
| 백엔드/DB | Supabase (PostgreSQL + Realtime) |
| 애니메이션 | Framer Motion, Canvas API |
| 배포 | Vercel |

## 로컬 개발 환경 설정

### 사전 요구사항

- Node.js 20 이상
- Supabase 프로젝트

### 설치

```bash
git clone https://github.com/Gwanghun/oomool_clean.git
cd oomool_clean
npm install
```

### 환경 변수 설정

`.env.local` 파일을 생성하고 아래 값을 입력합니다:

```
NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
```

### DB 스키마 적용

Supabase 대시보드 SQL 에디터에서 `supabase/schema.sql` 내용을 실행합니다.

### 개발 서버 실행

```bash
npm run dev
```

브라우저에서 [http://localhost:3000](http://localhost:3000) 접속

## 배포 (Vercel)

```bash
npx vercel --prod
```

환경 변수 설정 (trailing newline 없이 `printf` 사용):

```bash
printf 'https://<your-project>.supabase.co' | vercel env add NEXT_PUBLIC_SUPABASE_URL production
printf '<your-anon-key>' | vercel env add NEXT_PUBLIC_SUPABASE_ANON_KEY production
```

> **주의:** `echo` 대신 `printf`를 사용해야 합니다. `echo`로 입력하면 trailing newline이 포함되어 Realtime WebSocket 연결이 실패합니다.

## DB 스키마 요약

```sql
rooms        -- 방 (월별 1개, status: waiting | playing | done)
participants -- 참여자 (nickname, avatar_color, gender, slot)
zones        -- 청소 구역 (name, order, is_restricted)
assignments  -- 배정 결과 (participant_id → zone_id)
```

- `participants.gender`: `'male'` | `'female'` — 남성은 `is_restricted = true` 구역 배정 제외
- `zones.is_restricted`: 이름에 `밀대` 포함 시 자동으로 `true` 설정
