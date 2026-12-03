/** 文本分析：字符统计、香农熵、词频与十六进制预览 */
/** 文本分析结果 */
export interface TextStats {
    /** 字符数（按 Unicode 码点计） */
    chars: number;
    /** UTF-8 字节数 */
    byteLength: number;
    /** 行数 */
    lines: number;
    /** 单词数（按空白分隔） */
    words: number;
    /** 不同字符数 */
    unique: number;
    /** 香农熵（按字符） */
    entropy: number;
    /** 出现次数最多的字符及次数 */
    top: Array<[string, number]>;
    /** 十六进制预览（字节之间空格分隔） */
    hex: string;
    /** 是否因超出上限被截断 */
    truncated: boolean;
}
/** 文本分析选项 */
export interface AnalyzeTextOptions {
    /** 词频返回数量，默认 12 */
    topLimit?: number;
    /** 十六进制预览的最大字节数，默认 512 */
    hexLimit?: number;
}
/** 文本快速操作 */
export type TextOperation = 'trim' | 'noBlank' | 'upper' | 'lower' | 'reverse';
/** 计算香农熵（按字符） */
export declare function shannonEntropy(text: string): number;
/** 分析文本统计信息 */
export declare function analyzeText(text: string, options?: AnalyzeTextOptions): TextStats;
/** 应用文本快速操作 */
export declare function transformText(text: string, operation: TextOperation): string;
