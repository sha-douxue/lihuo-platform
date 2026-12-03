/** CRC32 校验算法实现 */
/** 计算字节数组的 CRC32 无符号整数 */
export declare function crc32Bytes(bytes: Uint8Array): number;
/** 计算 CRC32 并输出 8 位十六进制字符串 */
export declare function crc32Hex(bytes: Uint8Array): string;
