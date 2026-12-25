/*
 * MOSOL 웹(PWA) 설정 — 공개 값만 둡니다.
 *
 * · SUPABASE_URL / SUPABASE_KEY 는 MOIRE BROWSER 앱(2.25.0)의 SupabaseSync.kt 값과 같은
 *   공개(publishable) 키입니다. 앱에 넣어도 되는 키이고 권한은 전부 RLS 가 정합니다.
 * · service_role(비밀) 키 · DB 비밀번호 · 서명 키는 **절대 여기에 넣지 마세요**.
 *   (이 프로젝트는 GitHub Pages 등 공개 호스팅에 올려도 되는 정적 프론트입니다.)
 * · 사용자 명시 요청 시 이 파일의 값만 바꾸면 됩니다.
 */
window.MOSOL_CONFIG = {
  SUPABASE_URL: 'https://pvrfqlylvwcbkmebqfyi.supabase.co',
  SUPABASE_KEY: 'sb_publishable_4_XMNzIdenwFkDqofyWRrw_fR42S3wz',
  MEDIA_BUCKET: 'mosol-media',
  APP_NAME: 'MOSOL',
  WEB_VERSION: '1.1.0',
  MOIRE_COMPAT: '2.25.0',
  /* 운영 기본값 */
  INVITE_EXPIRES_HOURS: 168,   // 7일
  INVITE_TTL_DAYS: 7
};
