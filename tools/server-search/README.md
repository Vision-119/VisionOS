# 서버 자료 검색기 (ServerSearch)

회사 서버(Z: RaiDrive)의 폴더·파일을 사업명·회사명으로 찾는 Windows 프로그램입니다. VISION OS 홈의 「서버 자료 검색」 버튼이 `vsfind://` 링크로 이 프로그램을 엽니다.

> 이 폴더는 **보관용 사본**입니다. 직원들이 실제로 쓰는 원본은 서버에 있습니다:
> `Z:\04.기업부설연구소\Visionable\08. AI 자동화\R. 비전 루틴\서버색인\서버검색기`
> 원본을 고치면 이 사본도 같이 바꿔 주세요 (2026-12-09 복사).

## 파일

| 파일 | 하는 일 |
|---|---|
| `ServerSearch.ps1` | 검색기 본체 (PowerShell + WinForms). 처음 실행 때 폴더 목록을 만들어 `%LOCALAPPDATA%\ServerSearch\index.tsv` 에 저장 |
| `ServerSearch_Run.bat` | 더블클릭으로 검색기 실행 |
| `vsfind_register.bat` | `vsfind://` 링크 등록 (현재 Windows 사용자만, 관리자 권한 불필요). 홈 버튼이 열리려면 PC마다 한 번 실행 |
| `vsfind_unregister.bat` | `vsfind://` 링크 등록 해제 |

## PC마다 한 번

1. 서버 원본 폴더에서 `vsfind_register.bat` 더블클릭 (등록되는 경로는 이 파일이 있는 위치입니다. 드라이브 문자가 Z: 가 아니어도 됩니다).
2. VISION OS 홈 → 「서버 자료 검색」 클릭 → 브라우저가 "열까요?" 물으면 "항상 허용".
3. 서버 폴더 이름이나 위치가 바뀌면 1번을 다시 실행합니다.

## 참고

- 웹 페이지는 보안상 PC 프로그램을 직접 실행할 수 없어서, Windows 에 등록한 링크(`vsfind://`)로 엽니다. 링크 뒤에 붙는 글자는 검색기가 읽지 않습니다.
- 나중에 회사 서버가 준비되면 이 검색은 VISION OS 안으로 옮길 계획입니다 (DB `file_entry` 테이블, worker 가 NAS 색인). 그때 `ServerSearch.ps1` 의 경로 분석(연도·구분·발주처·사업명) 규칙을 그대로 씁니다.
