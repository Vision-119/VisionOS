# worker — Python 작업 서버

비어 있는 자리입니다. 여기에 Python 3.12 작업 서버를 만듭니다.

- HTTP 포트 없음. `job` 테이블을 `FOR UPDATE SKIP LOCKED`로 가져가 처리하고 결과를 DB에 씀
- 살아 있는지는 `worker_heartbeat` 테이블로 표시
- DB 접속 계정은 `vos_worker` (전부 읽기 + 색인·작업 큐·알림만 쓰기)
- NAS는 읽기 전용으로 연결 (쓰기는 「자동화」 폴더만)
- 실행 연결: `../infra/docker-compose.yml`의 `worker` 서비스 주석 해제

참고: `../docs/knowledge-base/topics/infra/service-split.md`, `compose-layout.md` (Dockerfile 뼈대 포함)
