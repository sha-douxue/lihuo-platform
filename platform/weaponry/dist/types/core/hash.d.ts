export { md5Bytes, md5Text } from './md5';
export { crc32Bytes, crc32Hex } from './crc32';
/** 支持的哈希算法 */
export type HashAlgorithm = 'md5' | 'sha1' | 'sha256' | 'sha512' | 'crc32';
/** 全部摘要结果 */
export interface DigestMap {
    md5: string;
    sha1: string;
    sha256: string;
    sha512: string;
    crc32: string;
}
/** 哈希输入 */
export type HashInput = string | Uint8Array | ArrayBuffer;
/** ArrayBuffer 转小写十六进制 */
export declare function toHex(buffer: ArrayBuffer): string;
/** 计算单个算法摘要 */
export declare function hashBytes(algorithm: HashAlgorithm, input: HashInput): Promise<string>;
/** 计算全部摘要，与内置哈希工作台行为一致 */
export declare function computeDigests(input: HashInput): Promise<DigestMap>;
