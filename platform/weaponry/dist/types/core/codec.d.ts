/** 内置编码/解码算法集合，全部在浏览器本地完成计算 */
export type CodecMode = 'base64' | 'base32' | 'hex' | 'url' | 'unicode' | 'html' | 'binary' | 'js' | 'rot13' | 'caesar' | 'atbash' | 'morse' | 'bacon' | 'fence' | 'reverse';
export interface CodecOption {
    key: CodecMode;
    label: string;
    param?: 'shift' | 'rails';
    hint?: string;
}
/** 可用的编码模式列表 */
export declare const CODEC_OPTIONS: CodecOption[];
/** 统一转换入口：decode=false 编码，decode=true 解码 */
export declare function transform(mode: CodecMode, input: string, decode: boolean, param?: number): string;
