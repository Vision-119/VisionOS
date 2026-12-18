# 노션 팀 페이지 · 기록 스킬

| 파일 | 용도 |
|---|---|
| [cowork-setup-prompt.md](cowork-setup-prompt.md) | Cowork에 붙여 넣으면 노션에 VISION OS 허브 페이지 + 「문서」·「업데이트 로그」 데이터베이스와 첫 내용을 만듦 (한 번만) |
| [../../.claude/skills/log-update/SKILL.md](../../.claude/skills/log-update/SKILL.md) | 결정·작업·설정·문제를 「업데이트 로그」에 한 줄씩 남기는 스킬 |
| [../../.claude/skills/log-setup/SKILL.md](../../.claude/skills/log-setup/SKILL.md) | 아키텍처·셋업·계정 지도 문서를 최신으로 유지하는 스킬 |

## 순서
1. Cowork에서 노션 커넥터를 **VISION OS 페이지를 둘 워크스페이스**로 연결.
2. `cowork-setup-prompt.md`의 `---` 사이를 붙여 넣어 페이지 생성 → 결과로 받은 두 데이터베이스 링크 확인.
3. Cowork의 스킬 설정에서 `log-update`, `log-setup` 폴더를 각각 스킬로 추가 (Claude Code에서는 이 저장소의 `.claude/skills/`가 그대로 쓰임).
4. 이후: "기록해줘" → log-update, "셋업 문서 갱신" → log-setup.

비밀번호·키·연결 문자열은 어느 단계에서도 노션에 적지 않습니다.
