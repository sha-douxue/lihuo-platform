/** 进制转换：常用进制联动与 2 - 36 任意进制转换 */
/** 常用进制字段 */
export type CommonBaseField = 'bin' | 'oct' | 'dec' | 'hex';
/** 常用进制转换结果 */
export interface BaseValues {
    bin: string;
    oct: string;
    dec: string;
    hex: string;
}
/** 可用数字字符表，最大支持 36 进制 */
export declare const BASE_DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
/** 按任意进制解析字符串为 BigInt，包含非法字符时返回 null */
export declare function parseBase(input: string, base: number): bigint | null;
/** 把 BigInt 转换为任意进制字符串，负数保留负号 */
export declare function toBase(value: bigint, base: number): string;
/**
 * 任意进制转换，输出大写。
 * 空输入返回空字符串；输入不合法时抛出 Error。
 */
export declare function convertBase(input: string, fromBase: number, toBaseValue: number): string;
/** 把某一常用进制的输入联动转换为二/八/十/十六进制，输入非法返回 null */
export declare function convertToCommonBases(input: string, field: CommonBaseField | number): BaseValues | null;
