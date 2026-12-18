/** 앞의 드라이브 글자와 그 뒤 '\'·'/' (Z:\, \, //) */
const LEADING_DRIVE_AND_SLASH = /^(?:[A-Za-z]:)?[\\/]*/;

/**
 * `visionfolder:` 링크 (영업관리보드 도우미 visionfolder.vbs 가 연다).
 * 도우미는 드라이브 기준 상대경로만 받고 '\' 로 시작하는 경로는 거부하므로 드라이브와 앞 '\' 를 뗀다.
 * encodeURI 가 남기는 # 와 ? 도 막는다.
 */
export const visionFolderHref = (path: string): string =>
  "visionfolder:" + encodeURI(path.replace(LEADING_DRIVE_AND_SLASH, "")).replace(/#/g, "%23").replace(/\?/g, "%3F");
