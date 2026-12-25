# MOSOL 웹 (MOIRE SOCIAL PWA)

MOIRE BROWSER 안의 **MOSOL(모솔)** 을 아이폰 사파리에서도 앱처럼 쓸 수 있게 만든 정적 웹앱(PWA)입니다.
빌드 도구·CDN 없이 정적 파일 그대로 GitHub Pages에서 동작합니다.

- **라이브**: https://secret26ds-cloud.github.io/mosol-web/
- **초대 링크**: `https://secret26ds-cloud.github.io/mosol-web/?invite=코드`
- **미리보기(가짜 데이터)**: `https://secret26ds-cloud.github.io/mosol-web/?demo=1`

## 구성

- `index.html` · `styles.css` — 진입점과 다크 글래스 디자인
- `config.js` — Supabase URL · 공개(publishable) 키 (비밀 키 없음, 권한은 전부 RLS가 정합니다)
- `app.js` · `store.js` · `supabase-client.js` · `demo.js` · `holo.js` · `season.js` — 화면, 데이터 계층, 클라이언트, 데모, 배지 홀로그램, 겨울 테마
- `manifest.json` · `sw.js` · `icons/` — PWA 매니페스트 · 오프라인 셸 서비스 워커 · 아이콘

## 아이폰에서 앱처럼 쓰기

사파리로 초대 링크를 열고 입장한 뒤 **공유(⬆️) → 「홈 화면에 추가」 → 「추가」** 를 누르면 MOSOL 아이콘이 생깁니다.

> 초대장 발급·입장 SQL은 이 공개 저장소에 포함하지 않습니다.

## 1.1 (2026-12-25)

- 하단 플로팅 알약 네비게이션 — 활성 탭 하이라이트가 미끄러져 이동
- 상대방 프로필 화면 — 피드·댓글·스토리·DM·알림에서 아바타/닉네임을 눌러 이동
- 팔로우 / 차단 — `mosol_follows` · `mosol_blocks` (안드로이드 앱과 같은 표), 차단 확인 모달 · 차단한 계정 목록 · 차단 계정 숨김
- 알림 헤더 「모두 읽음」 버튼 잘림 수정
