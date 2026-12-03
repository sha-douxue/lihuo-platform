(function(global, factory) {
  typeof exports === "object" && typeof module !== "undefined" ? factory(exports) : typeof define === "function" && define.amd ? define(["exports"], factory) : (global = typeof globalThis !== "undefined" ? globalThis : global || self, factory(global.CTFWeaponry = {}));
})(this, (function(exports2) {
  "use strict";
  const CODEC_OPTIONS = [
    { key: "base64", label: "Base64" },
    { key: "base32", label: "Base32" },
    { key: "hex", label: "Hex 十六进制" },
    { key: "url", label: "URL 编码" },
    { key: "unicode", label: "Unicode 转义" },
    { key: "html", label: "HTML 实体" },
    { key: "binary", label: "二进制" },
    { key: "js", label: "JS 转义" },
    { key: "rot13", label: "ROT13" },
    { key: "caesar", label: "凯撒密码", param: "shift", hint: "位移量 1-25" },
    { key: "atbash", label: "Atbash 反字母" },
    { key: "morse", label: "摩尔斯电码" },
    { key: "bacon", label: "培根密码" },
    { key: "fence", label: "栅栏密码", param: "rails", hint: "栏数 2-20" },
    { key: "reverse", label: "文本反转" }
  ];
  const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const MORSE_MAP = {
    A: ".-",
    B: "-...",
    C: "-.-.",
    D: "-..",
    E: ".",
    F: "..-.",
    G: "--.",
    H: "....",
    I: "..",
    J: ".---",
    K: "-.-",
    L: ".-..",
    M: "--",
    N: "-.",
    O: "---",
    P: ".--.",
    Q: "--.-",
    R: ".-.",
    S: "...",
    T: "-",
    U: "..-",
    V: "...-",
    W: ".--",
    X: "-..-",
    Y: "-.--",
    Z: "--..",
    "0": "-----",
    "1": ".----",
    "2": "..---",
    "3": "...--",
    "4": "....-",
    "5": ".....",
    "6": "-....",
    "7": "--...",
    "8": "---..",
    "9": "----.",
    ".": ".-.-.-",
    ",": "--..--",
    "?": "..--..",
    "'": ".----.",
    "!": "-.-.--",
    "/": "-..-.",
    "(": "-.--.",
    ")": "-.--.-",
    "&": ".-...",
    ":": "---...",
    ";": "-.-.-.",
    "=": "-...-",
    "+": ".-.-.",
    "-": "-....-",
    "_": "..--.-",
    '"': ".-..-.",
    "$": "...-..-",
    "@": ".--.-."
  };
  const MORSE_REVERSE = Object.fromEntries(
    Object.entries(MORSE_MAP).map(([key, value]) => [value, key])
  );
  const HTML_NAMED = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " ",
    copy: "©",
    reg: "®",
    trade: "™",
    hellip: "…",
    mdash: "—",
    ndash: "–"
  };
  function textToBytes(text) {
    return new TextEncoder().encode(text);
  }
  function bytesToText(bytes) {
    return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  }
  function bytesToHex(bytes) {
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  function hexToBytes(hex) {
    let clean = hex.replace(/0x/gi, "").replace(/[^0-9a-fA-F]/g, "");
    if (clean.length % 2 !== 0) clean = "0" + clean;
    const output = new Uint8Array(clean.length / 2);
    for (let i = 0; i < output.length; i += 1) {
      output[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return output;
  }
  function base64Encode(text) {
    const bytes = textToBytes(text);
    let binary = "";
    const chunk = 32768;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
  function base64Decode(text) {
    let clean = text.replace(/[\s\r\n]/g, "").replace(/-/g, "+").replace(/_/g, "/");
    const remainder = clean.length % 4;
    if (remainder === 2) clean += "==";
    else if (remainder === 3) clean += "=";
    else if (remainder === 1) throw new Error("Base64 长度不合法");
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytesToText(bytes);
  }
  function base32Encode(text) {
    const bytes = textToBytes(text);
    let value = 0;
    let bits = 0;
    let output = "";
    for (let i = 0; i < bytes.length; i += 1) {
      value = value << 8 | bytes[i];
      bits += 8;
      while (bits >= 5) {
        output += BASE32_ALPHABET[value >>> bits - 5 & 31];
        bits -= 5;
      }
    }
    if (bits > 0) output += BASE32_ALPHABET[value << 5 - bits & 31];
    while (output.length % 8 !== 0) output += "=";
    return output;
  }
  function base32Decode(text) {
    const clean = text.replace(/=+$/g, "").replace(/\s/g, "").toUpperCase();
    let value = 0;
    let bits = 0;
    const output = [];
    for (const char of clean) {
      const index = BASE32_ALPHABET.indexOf(char);
      if (index < 0) throw new Error(`Base32 含有非法字符：${char}`);
      value = value << 5 | index;
      bits += 5;
      if (bits >= 8) {
        output.push(value >>> bits - 8 & 255);
        bits -= 8;
      }
    }
    return bytesToText(new Uint8Array(output));
  }
  function binaryEncode(text) {
    return Array.from(textToBytes(text), (byte) => byte.toString(2).padStart(8, "0")).join(" ");
  }
  function binaryDecode(text) {
    const clean = text.replace(/[^01]/g, "");
    if (clean.length % 8 !== 0) throw new Error("二进制长度不是 8 的倍数");
    const output = new Uint8Array(clean.length / 8);
    for (let i = 0; i < output.length; i += 1) {
      output[i] = parseInt(clean.slice(i * 8, i * 8 + 8), 2);
    }
    return bytesToText(output);
  }
  function htmlEncode(text) {
    return text.replace(/[\s\S]/g, (char) => {
      const code = char.codePointAt(0) ?? 0;
      if (char === "&") return "&amp;";
      if (char === "<") return "&lt;";
      if (char === ">") return "&gt;";
      if (char === '"') return "&quot;";
      if (char === "'") return "&#39;";
      if (code > 126) return `&#x${code.toString(16)};`;
      return char;
    });
  }
  function htmlDecode(text) {
    return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity) => {
      if (entity.startsWith("#x") || entity.startsWith("#X")) {
        return String.fromCodePoint(parseInt(entity.slice(2), 16));
      }
      if (entity.startsWith("#")) {
        return String.fromCodePoint(parseInt(entity.slice(1), 10));
      }
      return HTML_NAMED[entity.toLowerCase()] ?? match;
    });
  }
  function jsEncode(text) {
    let output = "";
    for (let i = 0; i < text.length; i += 1) {
      const code = text.charCodeAt(i);
      const char = text[i];
      if (/[A-Za-z0-9]/.test(char)) {
        output += char;
      } else if (code < 256) {
        output += "\\x" + code.toString(16).padStart(2, "0");
      } else {
        output += "\\u" + code.toString(16).padStart(4, "0");
      }
    }
    return output;
  }
  function jsDecode(text) {
    return text.replace(
      /\\x([0-9a-fA-F]{2})|\\u([0-9a-fA-F]{4})|\\([nrtbfv0'"\\])/g,
      (match, hex2, hex4, simple) => {
        if (hex2) return String.fromCharCode(parseInt(hex2, 16));
        if (hex4) return String.fromCharCode(parseInt(hex4, 16));
        const map = {
          n: "\n",
          r: "\r",
          t: "	",
          b: "\b",
          f: "\f",
          v: "\v",
          "0": "\0"
        };
        return map[simple] ?? simple ?? match;
      }
    );
  }
  function caesar(text, shift) {
    const offset = (shift % 26 + 26) % 26;
    return text.replace(/[a-zA-Z]/g, (char) => {
      const base = char <= "Z" ? 65 : 97;
      return String.fromCharCode((char.charCodeAt(0) - base + offset) % 26 + base);
    });
  }
  function atbash(text) {
    return text.replace(/[a-zA-Z]/g, (char) => {
      const base = char <= "Z" ? 65 : 97;
      return String.fromCharCode(base + (25 - (char.charCodeAt(0) - base)));
    });
  }
  function morseEncode(text) {
    return text.toUpperCase().split(/\s+/).filter(Boolean).map((word) => Array.from(word).map((char) => MORSE_MAP[char] ?? char).join(" ")).join(" / ");
  }
  function morseDecode(text) {
    return text.trim().split(/\s*\/\s*|\s{3,}/).filter(Boolean).map(
      (word) => word.trim().split(/\s+/).map((code) => MORSE_REVERSE[code] ?? code).join("")
    ).join(" ");
  }
  function baconEncode(text) {
    return Array.from(text.toUpperCase()).filter((char) => char >= "A" && char <= "Z").map((char) => {
      const value = char.charCodeAt(0) - 65;
      return value.toString(2).padStart(5, "0").replace(/0/g, "A").replace(/1/g, "B");
    }).join(" ");
  }
  function baconDecode(text) {
    const bits = text.toUpperCase().replace(/[^AB01]/g, "").replace(/0/g, "A").replace(/1/g, "B");
    if (bits.length % 5 !== 0) throw new Error("培根密码长度不是 5 的倍数");
    let output = "";
    for (let i = 0; i < bits.length; i += 5) {
      const value = parseInt(bits.slice(i, i + 5).replace(/A/g, "0").replace(/B/g, "1"), 2);
      output += value < 26 ? String.fromCharCode(65 + value) : "?";
    }
    return output;
  }
  function fenceEncode(text, rails) {
    const chars = Array.from(text);
    const count = Math.max(2, Math.min(20, Math.floor(rails) || 2));
    let output = "";
    for (let rail = 0; rail < count; rail += 1) {
      for (let i = rail; i < chars.length; i += count) output += chars[i];
    }
    return output;
  }
  function fenceDecode(text, rails) {
    const chars = Array.from(text);
    const count = Math.max(2, Math.min(20, Math.floor(rails) || 2));
    const output = new Array(chars.length);
    let index = 0;
    for (let rail = 0; rail < count; rail += 1) {
      for (let i = rail; i < chars.length; i += count) {
        output[i] = chars[index];
        index += 1;
      }
    }
    return output.join("");
  }
  function transform(mode, input, decode, param = 13) {
    switch (mode) {
      case "base64":
        return decode ? base64Decode(input) : base64Encode(input);
      case "base32":
        return decode ? base32Decode(input) : base32Encode(input);
      case "hex":
        return decode ? bytesToText(hexToBytes(input)) : bytesToHex(textToBytes(input));
      case "url":
        return decode ? decodeURIComponent(input) : encodeURIComponent(input);
      case "unicode":
        return decode ? input.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))) : Array.from(input).map((char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0")).join("");
      case "html":
        return decode ? htmlDecode(input) : htmlEncode(input);
      case "binary":
        return decode ? binaryDecode(input) : binaryEncode(input);
      case "js":
        return decode ? jsDecode(input) : jsEncode(input);
      case "rot13":
        return caesar(input, decode ? -13 : 13);
      case "caesar":
        return caesar(input, decode ? -param : param);
      case "atbash":
        return atbash(input);
      case "morse":
        return decode ? morseDecode(input) : morseEncode(input);
      case "bacon":
        return decode ? baconDecode(input) : baconEncode(input);
      case "fence":
        return decode ? fenceDecode(input, param) : fenceEncode(input, param);
      case "reverse":
        return Array.from(input).reverse().join("");
      default:
        return input;
    }
  }
  const BASE_DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
  function assertBase(base) {
    if (!Number.isInteger(base) || base < 2 || base > 36) {
      throw new RangeError("进制必须是 2 到 36 之间的整数");
    }
  }
  function parseBase(input, base) {
    assertBase(base);
    const clean = input.trim().toLowerCase();
    if (!clean) return null;
    let value = 0n;
    const radix = BigInt(base);
    for (const char of clean) {
      const digit = BASE_DIGITS.indexOf(char);
      if (digit < 0 || digit >= base) return null;
      value = value * radix + BigInt(digit);
    }
    return value;
  }
  function toBase(value, base) {
    assertBase(base);
    if (value === 0n) return "0";
    const negative = value < 0n;
    let current = negative ? -value : value;
    const radix = BigInt(base);
    let output = "";
    while (current > 0n) {
      output = BASE_DIGITS[Number(current % radix)] + output;
      current /= radix;
    }
    return negative ? `-${output}` : output;
  }
  function convertBase(input, fromBase, toBaseValue) {
    assertBase(fromBase);
    assertBase(toBaseValue);
    if (!input.trim()) return "";
    const parsed = parseBase(input, fromBase);
    if (parsed === null) throw new Error("输入包含非法字符或超出进制范围");
    return toBase(parsed, toBaseValue).toUpperCase();
  }
  function convertToCommonBases(input, field) {
    const map = { bin: 2, oct: 8, dec: 10, hex: 16 };
    const base = typeof field === "number" ? field : map[field];
    const parsed = parseBase(input, base);
    if (parsed === null) return null;
    return {
      bin: toBase(parsed, 2),
      oct: toBase(parsed, 8),
      dec: toBase(parsed, 10),
      hex: toBase(parsed, 16)
    };
  }
  function shannonEntropy(text) {
    if (!text) return 0;
    const counts = /* @__PURE__ */ new Map();
    for (const char of text) counts.set(char, (counts.get(char) ?? 0) + 1);
    const length = Array.from(text).length;
    let entropy = 0;
    counts.forEach((count) => {
      const probability = count / length;
      entropy -= probability * Math.log2(probability);
    });
    return entropy;
  }
  function analyzeText(text, options = {}) {
    const topLimit = Math.max(1, Math.floor(options.topLimit ?? 12));
    const hexLimit = Math.max(1, Math.floor(options.hexLimit ?? 512));
    const chars = Array.from(text);
    const encoded = new TextEncoder().encode(text);
    const byteLength = encoded.length;
    const lines = text ? text.split(/\r\n|\r|\n/).length : 0;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const unique = new Set(chars).size;
    const entropy = shannonEntropy(text);
    const counts = /* @__PURE__ */ new Map();
    for (const char of chars) counts.set(char, (counts.get(char) ?? 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, topLimit);
    const bytes = encoded.slice(0, hexLimit);
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(" ");
    return {
      chars: chars.length,
      byteLength,
      lines,
      words,
      unique,
      entropy,
      top,
      hex,
      truncated: byteLength > hexLimit
    };
  }
  function transformText(text, operation) {
    switch (operation) {
      case "trim":
        return text.trim();
      case "noBlank":
        return text.split(/\r?\n/).filter((line) => line.trim()).join("\n");
      case "upper":
        return text.toUpperCase();
      case "lower":
        return text.toLowerCase();
      case "reverse":
        return Array.from(text).reverse().join("");
      default:
        return text;
    }
  }
  function formatLocal(date) {
    const pad2 = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
  }
  function formatDateTimeInput(date) {
    const pad2 = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
  }
  function parseTimestamp(input) {
    const raw = typeof input === "number" ? String(input) : input.trim();
    const value = Number(raw);
    if (!Number.isFinite(value) || value <= 0) return null;
    const millis = raw.length >= 13 ? value : value * 1e3;
    const date = new Date(millis);
    if (Number.isNaN(date.getTime())) return null;
    return {
      local: formatLocal(date),
      utc: date.toUTCString(),
      iso: date.toISOString(),
      seconds: Math.floor(millis / 1e3),
      millis
    };
  }
  function dateToTimestamps(date) {
    const millis = date.getTime();
    if (Number.isNaN(millis)) return null;
    return {
      seconds: Math.floor(millis / 1e3),
      millis,
      utc: date.toUTCString()
    };
  }
  function parseDateTimeInput(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  const SHIFT = [
    7,
    12,
    17,
    22,
    7,
    12,
    17,
    22,
    7,
    12,
    17,
    22,
    7,
    12,
    17,
    22,
    5,
    9,
    14,
    20,
    5,
    9,
    14,
    20,
    5,
    9,
    14,
    20,
    5,
    9,
    14,
    20,
    4,
    11,
    16,
    23,
    4,
    11,
    16,
    23,
    4,
    11,
    16,
    23,
    4,
    11,
    16,
    23,
    6,
    10,
    15,
    21,
    6,
    10,
    15,
    21,
    6,
    10,
    15,
    21,
    6,
    10,
    15,
    21
  ];
  const K = new Uint32Array(64);
  for (let i = 0; i < 64; i += 1) {
    K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
  }
  function rotl(value, count) {
    return (value << count | value >>> 32 - count) >>> 0;
  }
  function pad(bytes) {
    const length = bytes.length;
    const bitLength = length * 8;
    const withOne = length + 1;
    const zeroCount = (56 - withOne % 64 + 64) % 64;
    const total = withOne + zeroCount + 8;
    const output = new Uint8Array(total);
    output.set(bytes);
    output[length] = 128;
    const view = new DataView(output.buffer);
    view.setUint32(total - 8, bitLength >>> 0, true);
    view.setUint32(total - 4, Math.floor(bitLength / 4294967296), true);
    return output;
  }
  function wordToHex(word) {
    let text = "";
    for (let i = 0; i < 4; i += 1) {
      text += (word >>> i * 8 & 255).toString(16).padStart(2, "0");
    }
    return text;
  }
  function md5Bytes(bytes) {
    const message = pad(bytes);
    let a0 = 1732584193;
    let b0 = 4023233417;
    let c0 = 2562383102;
    let d0 = 271733878;
    for (let offset = 0; offset < message.length; offset += 64) {
      const block = new Uint32Array(16);
      for (let i = 0; i < 16; i += 1) {
        const p = offset + i * 4;
        block[i] = message[p] | message[p + 1] << 8 | message[p + 2] << 16 | message[p + 3] << 24;
      }
      let a = a0;
      let b = b0;
      let c = c0;
      let d = d0;
      for (let i = 0; i < 64; i += 1) {
        let f = 0;
        let g = 0;
        if (i < 16) {
          f = b & c | ~b & d;
          g = i;
        } else if (i < 32) {
          f = d & b | ~d & c;
          g = 5 * i + 1 & 15;
        } else if (i < 48) {
          f = b ^ c ^ d;
          g = 3 * i + 5 & 15;
        } else {
          f = c ^ (b | ~d);
          g = 7 * i & 15;
        }
        const sum = a + f + K[i] + block[g] >>> 0;
        const nextB = b + rotl(sum, SHIFT[i]) >>> 0;
        a = d;
        d = c;
        c = b;
        b = nextB;
      }
      a0 = a0 + a >>> 0;
      b0 = b0 + b >>> 0;
      c0 = c0 + c >>> 0;
      d0 = d0 + d >>> 0;
    }
    return wordToHex(a0) + wordToHex(b0) + wordToHex(c0) + wordToHex(d0);
  }
  function md5Text(text) {
    return md5Bytes(new TextEncoder().encode(text));
  }
  let table = null;
  function buildTable() {
    const data = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let value = i;
      for (let j = 0; j < 8; j += 1) {
        value = value & 1 ? 3988292384 ^ value >>> 1 : value >>> 1;
      }
      data[i] = value >>> 0;
    }
    return data;
  }
  function crc32Bytes(bytes) {
    if (!table) table = buildTable();
    let crc = 4294967295;
    for (let i = 0; i < bytes.length; i += 1) {
      crc = table[(crc ^ bytes[i]) & 255] ^ crc >>> 8;
    }
    return (crc ^ 4294967295) >>> 0;
  }
  function crc32Hex(bytes) {
    return crc32Bytes(bytes).toString(16).padStart(8, "0");
  }
  function toHex(buffer) {
    return Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  function toBytes(input) {
    if (typeof input === "string") return new TextEncoder().encode(input);
    if (input instanceof Uint8Array) return input;
    return new Uint8Array(input);
  }
  async function hashBytes(algorithm, input) {
    const bytes = toBytes(input);
    if (algorithm === "md5") return md5Bytes(bytes);
    if (algorithm === "crc32") return crc32Hex(bytes);
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) throw new Error("当前运行环境不支持 WebCrypto，无法计算 SHA 摘要");
    const name = algorithm === "sha1" ? "SHA-1" : algorithm === "sha256" ? "SHA-256" : "SHA-512";
    const digest = await subtle.digest(name, bytes.slice());
    return toHex(digest);
  }
  async function computeDigests(input) {
    const bytes = toBytes(input);
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) throw new Error("当前运行环境不支持 WebCrypto，无法计算 SHA 摘要");
    const [sha1, sha256, sha512] = await Promise.all([
      subtle.digest("SHA-1", bytes.slice()),
      subtle.digest("SHA-256", bytes.slice()),
      subtle.digest("SHA-512", bytes.slice())
    ]);
    return {
      md5: md5Bytes(bytes),
      crc32: crc32Hex(bytes),
      sha1: toHex(sha1),
      sha256: toHex(sha256),
      sha512: toHex(sha512)
    };
  }
  function formatSize(bytes) {
    if (!bytes) return "—";
    const units = ["B", "KB", "MB", "GB", "TB"];
    let value = bytes;
    let index = 0;
    while (value >= 1024 && index < units.length - 1) {
      value /= 1024;
      index += 1;
    }
    return `${value.toFixed(value >= 100 || index === 0 ? 0 : 1)} ${units[index]}`;
  }
  function formatUptime(seconds) {
    if (seconds < 60) return `${seconds} 秒`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes} 分钟`;
    const hours = Math.floor(minutes / 60);
    return `${hours} 小时 ${minutes % 60} 分钟`;
  }
  function kindLabel(kind) {
    const map = {
      exe: "可执行程序",
      jar: "Java 应用",
      py: "Python 脚本",
      bat: "批处理",
      url: "在线链接",
      lnk: "快捷方式",
      dir: "目录"
    };
    return map[kind] ?? kind;
  }
  async function copyText(text) {
    try {
      if (typeof navigator === "undefined" || typeof document === "undefined") return false;
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      return ok;
    } catch {
      return false;
    }
  }
  function cx(...values) {
    return values.filter(Boolean).join(" ");
  }
  class AgentApiError extends Error {
    constructor(message, code = "AGENT_REQUEST_FAILED", status = 0) {
      super(message);
      this.name = "AgentApiError";
      this.code = code;
      this.status = status;
    }
  }
  function createAgentClient(options = {}) {
    const baseUrl = (options.baseUrl ?? "").replace(/\/+$/, "");
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    if (typeof fetchImpl !== "function") {
      throw new AgentApiError("当前运行环境不支持 fetch，请通过 fetchImpl 注入", "AGENT_UNSUPPORTED");
    }
    const doFetch = fetchImpl;
    const defaultTimeout = options.timeoutMs ?? 6e4;
    async function request(path, method, body, timeoutMs = defaultTimeout) {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const response = await doFetch(`${baseUrl}${path}`, {
          method,
          headers: body === void 0 ? void 0 : { "Content-Type": "application/json" },
          body: body === void 0 ? void 0 : JSON.stringify(body),
          signal: controller ? controller.signal : void 0
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload || payload.ok !== true) {
          const message = payload && payload.message ? payload.message : `请求失败（${response.status}）`;
          const code = payload && payload.code ? payload.code : "AGENT_REQUEST_FAILED";
          throw new AgentApiError(message, code, response.status);
        }
        return payload.data;
      } catch (error) {
        if (error instanceof AgentApiError) throw error;
        const name = typeof error === "object" && error !== null ? error.name : "";
        if (name === "AbortError") {
          throw new AgentApiError("请求超时", "AGENT_TIMEOUT", 0);
        }
        const message = error instanceof Error ? error.message : String(error);
        throw new AgentApiError(message, "AGENT_NETWORK_ERROR", 0);
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    return {
      /** 获取提供商预设列表 */
      getProviders: () => request("/api/agent/providers", "GET"),
      /** 获取当前配置（密钥脱敏） */
      getConfig: () => request("/api/agent/config", "GET"),
      /** 更新提供商、密钥、模型、超时与重试次数 */
      updateConfig: (changes) => request("/api/agent/config", "POST", changes),
      /** 发送对话请求 */
      chat: (chatOptions) => request("/api/agent/chat", "POST", chatOptions)
    };
  }
  const VERSION = "1.0.0";
  exports2.AgentApiError = AgentApiError;
  exports2.BASE_DIGITS = BASE_DIGITS;
  exports2.CODEC_OPTIONS = CODEC_OPTIONS;
  exports2.VERSION = VERSION;
  exports2.analyzeText = analyzeText;
  exports2.computeDigests = computeDigests;
  exports2.convertBase = convertBase;
  exports2.convertToCommonBases = convertToCommonBases;
  exports2.copyText = copyText;
  exports2.crc32Bytes = crc32Bytes;
  exports2.crc32Hex = crc32Hex;
  exports2.createAgentClient = createAgentClient;
  exports2.cx = cx;
  exports2.dateToTimestamps = dateToTimestamps;
  exports2.formatDateTimeInput = formatDateTimeInput;
  exports2.formatLocal = formatLocal;
  exports2.formatSize = formatSize;
  exports2.formatUptime = formatUptime;
  exports2.hashBytes = hashBytes;
  exports2.kindLabel = kindLabel;
  exports2.md5Bytes = md5Bytes;
  exports2.md5Text = md5Text;
  exports2.parseBase = parseBase;
  exports2.parseDateTimeInput = parseDateTimeInput;
  exports2.parseTimestamp = parseTimestamp;
  exports2.shannonEntropy = shannonEntropy;
  exports2.toBase = toBase;
  exports2.toHex = toHex;
  exports2.transform = transform;
  exports2.transformText = transformText;
  Object.defineProperty(exports2, Symbol.toStringTag, { value: "Module" });
}));
//# sourceMappingURL=ctf-weaponry.umd.js.map
