/** 格式化与通用辅助函数 */
/** 格式化文件大小 */
export declare function formatSize(bytes: number): string;
/** 格式化运行时长 */
export declare function formatUptime(seconds: number): string;
/** 工具类型的中文名称 */
export declare function kindLabel(kind: string): string;
/** 复制文本到剪贴板，兼容不支持 Clipboard API 的环境；非浏览器环境返回 false */
export declare function copyText(text: string): Promise<boolean>;
/** 合并 className，过滤空值 */
export declare function cx(...values: Array<string | null | undefined | false>): string;
