/** MD5 摘要算法（RFC 1321）实现，用于浏览器端离线哈希计算 */
/** 计算字节数组的 MD5 十六进制摘要 */
export declare function md5Bytes(bytes: Uint8Array): string;
/** 计算字符串的 MD5 十六进制摘要 */
export declare function md5Text(text: string): string;
