/** 时间戳与日期时间转换 */
/** 时间戳解析结果 */
export interface ParsedTimestamp {
    /** 本地时间 YYYY-MM-DD HH:mm:ss */
    local: string;
    /** UTC 时间字符串 */
    utc: string;
    /** ISO 8601 字符串 */
    iso: string;
    /** 秒级时间戳 */
    seconds: number;
    /** 毫秒时间戳 */
    millis: number;
}
/** 日期时间转时间戳结果 */
export interface TimestampInfo {
    seconds: number;
    millis: number;
    utc: string;
}
/** 格式化为本地时间 YYYY-MM-DD HH:mm:ss */
export declare function formatLocal(date: Date): string;
/** 格式化为 datetime-local 输入框使用的 YYYY-MM-DDTHH:mm:ss */
export declare function formatDateTimeInput(date: Date): string;
/** 解析 10 位秒级或 13 位毫秒级时间戳，非法输入返回 null */
export declare function parseTimestamp(input: string | number): ParsedTimestamp | null;
/** 把 Date 转换为秒级、毫秒级时间戳与 UTC 字符串，非法日期返回 null */
export declare function dateToTimestamps(date: Date): TimestampInfo | null;
/** 解析 datetime-local 字符串（YYYY-MM-DDTHH:mm:ss），非法输入返回 null */
export declare function parseDateTimeInput(value: string): Date | null;
