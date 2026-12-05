const LEADING_DRIVE = /^[A-Za-z]:/;

/** `visionfolder:` 링크. 드라이브 글자를 뺀 경로를 encodeURI 하되, encodeURI 가 남기는 # 와 ? 도 막는다. */
export const visionFolderHref = (path: string): string =>
  "visionfolder:" + encodeURI(path.replace(LEADING_DRIVE, "")).replace(/#/g, "%23").replace(/\?/g, "%3F");
