var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// node_modules/@capacitor/core/dist/index.js
var ExceptionCode, CapacitorException, getPlatformId, createCapacitor, initCapacitorGlobal, Capacitor, registerPlugin, WebPlugin, encode, decode, CapacitorCookiesPluginWeb, CapacitorCookies, readBlobAsBase64, normalizeHttpHeaders, buildUrlParams, buildRequestInit, CapacitorHttpPluginWeb, CapacitorHttp, SystemBarsStyle, SystemBarType, SystemBarsPluginWeb, SystemBars;
var init_dist = __esm({
  "node_modules/@capacitor/core/dist/index.js"() {
    (function(ExceptionCode2) {
      ExceptionCode2["Unimplemented"] = "UNIMPLEMENTED";
      ExceptionCode2["Unavailable"] = "UNAVAILABLE";
    })(ExceptionCode || (ExceptionCode = {}));
    CapacitorException = class extends Error {
      constructor(message, code, data) {
        super(message);
        this.message = message;
        this.code = code;
        this.data = data;
      }
    };
    getPlatformId = (win) => {
      var _a, _b;
      if (win === null || win === void 0 ? void 0 : win.androidBridge) {
        return "android";
      } else if ((_b = (_a = win === null || win === void 0 ? void 0 : win.webkit) === null || _a === void 0 ? void 0 : _a.messageHandlers) === null || _b === void 0 ? void 0 : _b.bridge) {
        return "ios";
      } else {
        return "web";
      }
    };
    createCapacitor = (win) => {
      const capCustomPlatform = win.CapacitorCustomPlatform || null;
      const cap = win.Capacitor || {};
      const Plugins = cap.Plugins = cap.Plugins || {};
      const getPlatform = () => {
        return capCustomPlatform !== null ? capCustomPlatform.name : getPlatformId(win);
      };
      const isNativePlatform = () => getPlatform() !== "web";
      const isPluginAvailable = (pluginName) => {
        const plugin = registeredPlugins.get(pluginName);
        if (plugin === null || plugin === void 0 ? void 0 : plugin.platforms.has(getPlatform())) {
          return true;
        }
        if (getPluginHeader(pluginName)) {
          return true;
        }
        return false;
      };
      const getPluginHeader = (pluginName) => {
        var _a;
        return (_a = cap.PluginHeaders) === null || _a === void 0 ? void 0 : _a.find((h) => h.name === pluginName);
      };
      const handleError = (err) => win.console.error(err);
      const registeredPlugins = /* @__PURE__ */ new Map();
      const registerPlugin2 = (pluginName, jsImplementations = {}) => {
        const registeredPlugin = registeredPlugins.get(pluginName);
        if (registeredPlugin) {
          console.warn(`Capacitor plugin "${pluginName}" already registered. Cannot register plugins twice.`);
          return registeredPlugin.proxy;
        }
        const platform = getPlatform();
        const pluginHeader = getPluginHeader(pluginName);
        let jsImplementation;
        const loadPluginImplementation = async () => {
          if (!jsImplementation && platform in jsImplementations) {
            jsImplementation = typeof jsImplementations[platform] === "function" ? jsImplementation = await jsImplementations[platform]() : jsImplementation = jsImplementations[platform];
          } else if (capCustomPlatform !== null && !jsImplementation && "web" in jsImplementations) {
            jsImplementation = typeof jsImplementations["web"] === "function" ? jsImplementation = await jsImplementations["web"]() : jsImplementation = jsImplementations["web"];
          }
          return jsImplementation;
        };
        const createPluginMethod = (impl, prop) => {
          var _a, _b;
          if (pluginHeader) {
            const methodHeader = pluginHeader === null || pluginHeader === void 0 ? void 0 : pluginHeader.methods.find((m) => prop === m.name);
            if (methodHeader) {
              if (methodHeader.rtype === "promise") {
                return (options) => cap.nativePromise(pluginName, prop.toString(), options);
              } else {
                return (options, callback) => cap.nativeCallback(pluginName, prop.toString(), options, callback);
              }
            } else if (impl) {
              return (_a = impl[prop]) === null || _a === void 0 ? void 0 : _a.bind(impl);
            }
          } else if (impl) {
            return (_b = impl[prop]) === null || _b === void 0 ? void 0 : _b.bind(impl);
          } else {
            throw new CapacitorException(`"${pluginName}" plugin is not implemented on ${platform}`, ExceptionCode.Unimplemented);
          }
        };
        const createPluginMethodWrapper = (prop) => {
          let remove;
          const wrapper = (...args) => {
            const p = loadPluginImplementation().then((impl) => {
              const fn = createPluginMethod(impl, prop);
              if (fn) {
                const p2 = fn(...args);
                remove = p2 === null || p2 === void 0 ? void 0 : p2.remove;
                return p2;
              } else {
                throw new CapacitorException(`"${pluginName}.${prop}()" is not implemented on ${platform}`, ExceptionCode.Unimplemented);
              }
            });
            if (prop === "addListener") {
              p.remove = async () => remove();
            }
            return p;
          };
          wrapper.toString = () => `${prop.toString()}() { [capacitor code] }`;
          Object.defineProperty(wrapper, "name", {
            value: prop,
            writable: false,
            configurable: false
          });
          return wrapper;
        };
        const addListener = createPluginMethodWrapper("addListener");
        const removeListener = createPluginMethodWrapper("removeListener");
        const addListenerNative = (eventName, callback) => {
          const call = addListener({ eventName }, callback);
          const remove = async () => {
            const callbackId = await call;
            removeListener({
              eventName,
              callbackId
            }, callback);
          };
          const p = new Promise((resolve) => call.then(() => resolve({ remove })));
          p.remove = async () => {
            console.warn(`Using addListener() without 'await' is deprecated.`);
            await remove();
          };
          return p;
        };
        const proxy2 = new Proxy({}, {
          get(_, prop) {
            switch (prop) {
              // https://github.com/facebook/react/issues/20030
              case "$$typeof":
                return void 0;
              case "toJSON":
                return () => ({});
              case "addListener":
                return pluginHeader ? addListenerNative : addListener;
              case "removeListener":
                return removeListener;
              default:
                return createPluginMethodWrapper(prop);
            }
          }
        });
        Plugins[pluginName] = proxy2;
        registeredPlugins.set(pluginName, {
          name: pluginName,
          proxy: proxy2,
          platforms: /* @__PURE__ */ new Set([...Object.keys(jsImplementations), ...pluginHeader ? [platform] : []])
        });
        return proxy2;
      };
      if (!cap.convertFileSrc) {
        cap.convertFileSrc = (filePath) => filePath;
      }
      cap.getPlatform = getPlatform;
      cap.handleError = handleError;
      cap.isNativePlatform = isNativePlatform;
      cap.isPluginAvailable = isPluginAvailable;
      cap.registerPlugin = registerPlugin2;
      cap.Exception = CapacitorException;
      cap.DEBUG = !!cap.DEBUG;
      cap.isLoggingEnabled = !!cap.isLoggingEnabled;
      return cap;
    };
    initCapacitorGlobal = (win) => win.Capacitor = createCapacitor(win);
    Capacitor = /* @__PURE__ */ initCapacitorGlobal(typeof globalThis !== "undefined" ? globalThis : typeof self !== "undefined" ? self : typeof window !== "undefined" ? window : typeof global !== "undefined" ? global : {});
    registerPlugin = Capacitor.registerPlugin;
    WebPlugin = class {
      constructor() {
        this.listeners = {};
        this.retainedEventArguments = {};
        this.windowListeners = {};
      }
      addListener(eventName, listenerFunc) {
        let firstListener = false;
        const listeners = this.listeners[eventName];
        if (!listeners) {
          this.listeners[eventName] = [];
          firstListener = true;
        }
        this.listeners[eventName].push(listenerFunc);
        const windowListener = this.windowListeners[eventName];
        if (windowListener && !windowListener.registered) {
          this.addWindowListener(windowListener);
        }
        if (firstListener) {
          this.sendRetainedArgumentsForEvent(eventName);
        }
        const remove = async () => this.removeListener(eventName, listenerFunc);
        const p = Promise.resolve({ remove });
        return p;
      }
      async removeAllListeners() {
        this.listeners = {};
        for (const listener in this.windowListeners) {
          this.removeWindowListener(this.windowListeners[listener]);
        }
        this.windowListeners = {};
      }
      notifyListeners(eventName, data, retainUntilConsumed) {
        const listeners = this.listeners[eventName];
        if (!listeners) {
          if (retainUntilConsumed) {
            let args = this.retainedEventArguments[eventName];
            if (!args) {
              args = [];
            }
            args.push(data);
            this.retainedEventArguments[eventName] = args;
          }
          return;
        }
        listeners.forEach((listener) => listener(data));
      }
      hasListeners(eventName) {
        var _a;
        return !!((_a = this.listeners[eventName]) === null || _a === void 0 ? void 0 : _a.length);
      }
      registerWindowListener(windowEventName, pluginEventName) {
        this.windowListeners[pluginEventName] = {
          registered: false,
          windowEventName,
          pluginEventName,
          handler: (event) => {
            this.notifyListeners(pluginEventName, event);
          }
        };
      }
      unimplemented(msg = "not implemented") {
        return new Capacitor.Exception(msg, ExceptionCode.Unimplemented);
      }
      unavailable(msg = "not available") {
        return new Capacitor.Exception(msg, ExceptionCode.Unavailable);
      }
      async removeListener(eventName, listenerFunc) {
        const listeners = this.listeners[eventName];
        if (!listeners) {
          return;
        }
        const index = listeners.indexOf(listenerFunc);
        if (index !== -1) {
          this.listeners[eventName].splice(index, 1);
        }
        if (!this.listeners[eventName].length) {
          this.removeWindowListener(this.windowListeners[eventName]);
        }
      }
      addWindowListener(handle) {
        window.addEventListener(handle.windowEventName, handle.handler);
        handle.registered = true;
      }
      removeWindowListener(handle) {
        if (!handle) {
          return;
        }
        window.removeEventListener(handle.windowEventName, handle.handler);
        handle.registered = false;
      }
      sendRetainedArgumentsForEvent(eventName) {
        const args = this.retainedEventArguments[eventName];
        if (!args) {
          return;
        }
        delete this.retainedEventArguments[eventName];
        args.forEach((arg) => {
          this.notifyListeners(eventName, arg);
        });
      }
    };
    encode = (str) => encodeURIComponent(str).replace(/%(2[346B]|5E|60|7C)/g, decodeURIComponent).replace(/[()]/g, escape);
    decode = (str) => str.replace(/(%[\dA-F]{2})+/gi, decodeURIComponent);
    CapacitorCookiesPluginWeb = class extends WebPlugin {
      async getCookies() {
        const cookies = document.cookie;
        const cookieMap = {};
        cookies.split(";").forEach((cookie) => {
          if (cookie.length <= 0)
            return;
          let [key, value] = cookie.replace(/=/, "CAP_COOKIE").split("CAP_COOKIE");
          key = decode(key).trim();
          value = decode(value).trim();
          cookieMap[key] = value;
        });
        return cookieMap;
      }
      async setCookie(options) {
        try {
          const encodedKey = encode(options.key);
          const encodedValue = encode(options.value);
          const expires = options.expires ? `; expires=${options.expires.replace("expires=", "")}` : "";
          const path = (options.path || "/").replace("path=", "");
          const domain = options.url != null && options.url.length > 0 ? `domain=${options.url}` : "";
          document.cookie = `${encodedKey}=${encodedValue || ""}${expires}; path=${path}; ${domain};`;
        } catch (error) {
          return Promise.reject(error);
        }
      }
      async deleteCookie(options) {
        try {
          document.cookie = `${options.key}=; Max-Age=0`;
        } catch (error) {
          return Promise.reject(error);
        }
      }
      async clearCookies() {
        try {
          const cookies = document.cookie.split(";") || [];
          for (const cookie of cookies) {
            document.cookie = cookie.replace(/^ +/, "").replace(/=.*/, `=;expires=${(/* @__PURE__ */ new Date()).toUTCString()};path=/`);
          }
        } catch (error) {
          return Promise.reject(error);
        }
      }
      async clearAllCookies() {
        try {
          await this.clearCookies();
        } catch (error) {
          return Promise.reject(error);
        }
      }
    };
    CapacitorCookies = registerPlugin("CapacitorCookies", {
      web: () => new CapacitorCookiesPluginWeb()
    });
    readBlobAsBase64 = async (blob) => new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64String = reader.result;
        resolve(base64String.indexOf(",") >= 0 ? base64String.split(",")[1] : base64String);
      };
      reader.onerror = (error) => reject(error);
      reader.readAsDataURL(blob);
    });
    normalizeHttpHeaders = (headers = {}) => {
      const originalKeys = Object.keys(headers);
      const loweredKeys = Object.keys(headers).map((k) => k.toLocaleLowerCase());
      const normalized = loweredKeys.reduce((acc, key, index) => {
        acc[key] = headers[originalKeys[index]];
        return acc;
      }, {});
      return normalized;
    };
    buildUrlParams = (params, shouldEncode = true) => {
      if (!params)
        return null;
      const output = Object.entries(params).reduce((accumulator, entry) => {
        const [key, value] = entry;
        let encodedValue;
        let item;
        if (Array.isArray(value)) {
          item = "";
          value.forEach((str) => {
            encodedValue = shouldEncode ? encodeURIComponent(str) : str;
            item += `${key}=${encodedValue}&`;
          });
          item.slice(0, -1);
        } else {
          encodedValue = shouldEncode ? encodeURIComponent(value) : value;
          item = `${key}=${encodedValue}`;
        }
        return `${accumulator}&${item}`;
      }, "");
      return output.substr(1);
    };
    buildRequestInit = (options, extra = {}) => {
      const output = Object.assign({ method: options.method || "GET", headers: options.headers }, extra);
      const headers = normalizeHttpHeaders(options.headers);
      const type = headers["content-type"] || "";
      if (typeof options.data === "string") {
        output.body = options.data;
      } else if (type.includes("application/x-www-form-urlencoded")) {
        const params = new URLSearchParams();
        for (const [key, value] of Object.entries(options.data || {})) {
          params.set(key, value);
        }
        output.body = params.toString();
      } else if (type.includes("multipart/form-data") || options.data instanceof FormData) {
        const form = new FormData();
        if (options.data instanceof FormData) {
          options.data.forEach((value, key) => {
            form.append(key, value);
          });
        } else {
          for (const key of Object.keys(options.data)) {
            form.append(key, options.data[key]);
          }
        }
        output.body = form;
        const headers2 = new Headers(output.headers);
        headers2.delete("content-type");
        output.headers = headers2;
      } else if (type.includes("application/json") || typeof options.data === "object") {
        output.body = JSON.stringify(options.data);
      }
      return output;
    };
    CapacitorHttpPluginWeb = class extends WebPlugin {
      /**
       * Perform an Http request given a set of options
       * @param options Options to build the HTTP request
       */
      async request(options) {
        const requestInit = buildRequestInit(options, options.webFetchExtra);
        const urlParams = buildUrlParams(options.params, options.shouldEncodeUrlParams);
        const url = urlParams ? `${options.url}?${urlParams}` : options.url;
        const response = await fetch(url, requestInit);
        const contentType = response.headers.get("content-type") || "";
        let { responseType = "text" } = response.ok ? options : {};
        if (contentType.includes("application/json")) {
          responseType = "json";
        }
        let data;
        let blob;
        switch (responseType) {
          case "arraybuffer":
          case "blob":
            blob = await response.blob();
            data = await readBlobAsBase64(blob);
            break;
          case "json":
            data = await response.json();
            break;
          case "document":
          case "text":
          default:
            data = await response.text();
        }
        const headers = {};
        response.headers.forEach((value, key) => {
          headers[key] = value;
        });
        return {
          data,
          headers,
          status: response.status,
          url: response.url
        };
      }
      /**
       * Perform an Http GET request given a set of options
       * @param options Options to build the HTTP request
       */
      async get(options) {
        return this.request(Object.assign(Object.assign({}, options), { method: "GET" }));
      }
      /**
       * Perform an Http POST request given a set of options
       * @param options Options to build the HTTP request
       */
      async post(options) {
        return this.request(Object.assign(Object.assign({}, options), { method: "POST" }));
      }
      /**
       * Perform an Http PUT request given a set of options
       * @param options Options to build the HTTP request
       */
      async put(options) {
        return this.request(Object.assign(Object.assign({}, options), { method: "PUT" }));
      }
      /**
       * Perform an Http PATCH request given a set of options
       * @param options Options to build the HTTP request
       */
      async patch(options) {
        return this.request(Object.assign(Object.assign({}, options), { method: "PATCH" }));
      }
      /**
       * Perform an Http DELETE request given a set of options
       * @param options Options to build the HTTP request
       */
      async delete(options) {
        return this.request(Object.assign(Object.assign({}, options), { method: "DELETE" }));
      }
    };
    CapacitorHttp = registerPlugin("CapacitorHttp", {
      web: () => new CapacitorHttpPluginWeb()
    });
    (function(SystemBarsStyle2) {
      SystemBarsStyle2["Dark"] = "DARK";
      SystemBarsStyle2["Light"] = "LIGHT";
      SystemBarsStyle2["Default"] = "DEFAULT";
    })(SystemBarsStyle || (SystemBarsStyle = {}));
    (function(SystemBarType2) {
      SystemBarType2["StatusBar"] = "StatusBar";
      SystemBarType2["NavigationBar"] = "NavigationBar";
    })(SystemBarType || (SystemBarType = {}));
    SystemBarsPluginWeb = class extends WebPlugin {
      async setStyle() {
        this.unavailable("not available for web");
      }
      async setAnimation() {
        this.unavailable("not available for web");
      }
      async show() {
        this.unavailable("not available for web");
      }
      async hide() {
        this.unavailable("not available for web");
      }
    };
    SystemBars = registerPlugin("SystemBars", {
      web: () => new SystemBarsPluginWeb()
    });
  }
});

// node_modules/@aparajita/capacitor-secure-storage/dist/esm/definitions.js
var StorageErrorType, KeychainAccess, StorageError;
var init_definitions = __esm({
  "node_modules/@aparajita/capacitor-secure-storage/dist/esm/definitions.js"() {
    (function(StorageErrorType2) {
      StorageErrorType2["missingKey"] = "missingKey";
      StorageErrorType2["invalidData"] = "invalidData";
      StorageErrorType2["osError"] = "osError";
      StorageErrorType2["unknownError"] = "unknownError";
      StorageErrorType2["missingPrefix"] = "missingPrefix";
    })(StorageErrorType || (StorageErrorType = {}));
    (function(KeychainAccess2) {
      KeychainAccess2[KeychainAccess2["whenUnlocked"] = 0] = "whenUnlocked";
      KeychainAccess2[KeychainAccess2["whenUnlockedThisDeviceOnly"] = 1] = "whenUnlockedThisDeviceOnly";
      KeychainAccess2[KeychainAccess2["afterFirstUnlock"] = 2] = "afterFirstUnlock";
      KeychainAccess2[KeychainAccess2["afterFirstUnlockThisDeviceOnly"] = 3] = "afterFirstUnlockThisDeviceOnly";
      KeychainAccess2[KeychainAccess2["whenPasscodeSetThisDeviceOnly"] = 4] = "whenPasscodeSetThisDeviceOnly";
    })(KeychainAccess || (KeychainAccess = {}));
    StorageError = class extends Error {
      constructor(message, code) {
        super(message);
        this.name = "StorageError";
        this.code = code;
      }
    };
  }
});

// node_modules/@aparajita/capacitor-secure-storage/dist/esm/base.js
function isStorageErrorType(value) {
  return value !== void 0 && Object.keys(StorageErrorType).includes(value);
}
function parseISODate(isoDate) {
  const match = isoDateRE.exec(isoDate);
  if (match) {
    const year = Number.parseInt(match[1], 10);
    const month = Number.parseInt(match[2], 10) - 1;
    const day = Number.parseInt(match[3], 10);
    const hour = Number.parseInt(match[4], 10);
    const minute = Number.parseInt(match[5], 10);
    const second = Number.parseInt(match[6], 10);
    const millis = Number.parseInt(match[7], 10);
    const epochTime = Date.UTC(year, month, day, hour, minute, second, millis);
    return new Date(epochTime);
  }
  return null;
}
var SecureStorageBase, isoDateRE;
var init_base = __esm({
  "node_modules/@aparajita/capacitor-secure-storage/dist/esm/base.js"() {
    init_dist();
    init_definitions();
    SecureStorageBase = class _SecureStorageBase extends WebPlugin {
      constructor() {
        super(...arguments);
        this.prefix = "capacitor-storage_";
        this.sync = false;
        this.access = KeychainAccess.whenUnlocked;
      }
      async setSynchronize(sync) {
        this.sync = sync;
        if (Capacitor.getPlatform() === "ios") {
          return this.setSynchronizeKeychain({ sync });
        }
      }
      async getSynchronize() {
        return this.sync;
      }
      async setDefaultKeychainAccess(access) {
        this.access = access;
      }
      async tryOperation(operation) {
        try {
          return await operation();
        } catch (error) {
          if (error instanceof CapacitorException && isStorageErrorType(error.code)) {
            throw new StorageError(error.message, error.code);
          }
          throw error;
        }
      }
      async get(key, convertDate = true, sync) {
        if (key) {
          const { data } = await this.tryOperation(async () => this.internalGetItem({
            prefixedKey: this.prefixedKey(key),
            sync: sync !== null && sync !== void 0 ? sync : this.sync
          }));
          if (data === null) {
            return null;
          }
          if (convertDate) {
            const date = parseISODate(data);
            if (date) {
              return date;
            }
          }
          try {
            return JSON.parse(data);
          } catch (_a) {
            throw new StorageError("Invalid data", StorageErrorType.invalidData);
          }
        }
        return _SecureStorageBase.missingKey();
      }
      async getItem(key) {
        if (key) {
          const { data } = await this.tryOperation(async () => this.internalGetItem({
            prefixedKey: this.prefixedKey(key),
            sync: this.sync
          }));
          return data;
        }
        return null;
      }
      async set(key, data, convertDate = true, sync, access) {
        if (key) {
          let convertedData = data;
          if (convertDate && data instanceof Date) {
            convertedData = data.toISOString();
          }
          return this.tryOperation(async () => this.internalSetItem({
            prefixedKey: this.prefixedKey(key),
            data: JSON.stringify(convertedData),
            sync: sync !== null && sync !== void 0 ? sync : this.sync,
            access: access !== null && access !== void 0 ? access : this.access
          }));
        }
        return _SecureStorageBase.missingKey();
      }
      async setItem(key, value) {
        if (key) {
          return this.tryOperation(async () => this.internalSetItem({
            prefixedKey: this.prefixedKey(key),
            data: value,
            sync: this.sync,
            access: this.access
          }));
        }
        return _SecureStorageBase.missingKey();
      }
      async remove(key, sync) {
        if (key) {
          const { success } = await this.tryOperation(async () => this.internalRemoveItem({
            prefixedKey: this.prefixedKey(key),
            sync: sync !== null && sync !== void 0 ? sync : this.sync
          }));
          return success;
        }
        return _SecureStorageBase.missingKey();
      }
      async removeItem(key) {
        if (key) {
          await this.tryOperation(async () => this.internalRemoveItem({
            prefixedKey: this.prefixedKey(key),
            sync: this.sync
          }));
          return;
        }
        _SecureStorageBase.missingKey();
      }
      async clearItemsWithPrefix(options) {
        const prefix = this.checkPrefix(options.prefix);
        await this.tryOperation(async () => this.internalClearItemsWithPrefix({
          prefix,
          sync: this.sync
        }));
      }
      checkPrefix(prefix) {
        if (prefix.trim().length === 0) {
          throw new StorageError("Non-blank prefix provided", StorageErrorType.missingPrefix);
        }
        return prefix;
      }
      async keys(sync) {
        const { keys } = await this.tryOperation(async () => this.internalGetPrefixedKeys({
          prefix: this.prefix,
          sync: sync !== null && sync !== void 0 ? sync : this.sync
        }));
        const prefixLength = this.prefix.length;
        return keys.map((key) => key.slice(prefixLength));
      }
      async getKeyPrefix() {
        return this.prefix;
      }
      async setKeyPrefix(prefix) {
        this.prefix = this.checkPrefix(prefix);
      }
      prefixedKey(key) {
        return this.prefix + key;
      }
      static missingKey() {
        throw new StorageError("No key provided", StorageErrorType.missingKey);
      }
    };
    isoDateRE = /^"(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2}).(\d{3})Z"$/u;
  }
});

// node_modules/@aparajita/capacitor-secure-storage/dist/esm/web.js
var web_exports = {};
__export(web_exports, {
  SecureStorageWeb: () => SecureStorageWeb
});
var SecureStorageWeb;
var init_web = __esm({
  "node_modules/@aparajita/capacitor-secure-storage/dist/esm/web.js"() {
    init_base();
    SecureStorageWeb = class extends SecureStorageBase {
      // @native
      async setSynchronizeKeychain(_options) {
      }
      // @native
      // eslint-disable-next-line @typescript-eslint/require-await
      async internalGetItem(options) {
        return { data: localStorage.getItem(options.prefixedKey) };
      }
      // @native
      // eslint-disable-next-line @typescript-eslint/require-await
      async internalSetItem(options) {
        localStorage.setItem(options.prefixedKey, options.data);
      }
      // @native
      // eslint-disable-next-line @typescript-eslint/require-await
      async internalRemoveItem(options) {
        const item = localStorage.getItem(options.prefixedKey);
        if (item !== null) {
          localStorage.removeItem(options.prefixedKey);
          return { success: true };
        }
        return { success: false };
      }
      async clear() {
        const { keys } = await this.internalGetPrefixedKeys({ prefix: this.prefix });
        for (const key of keys) {
          localStorage.removeItem(key);
        }
      }
      // @native
      // eslint-disable-next-line @typescript-eslint/require-await
      async internalClearItemsWithPrefix(_options) {
        console.warn("internalClearItemsWithPrefix is native only");
      }
      // @native
      // eslint-disable-next-line @typescript-eslint/require-await
      async internalGetPrefixedKeys(options) {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key === null || key === void 0 ? void 0 : key.startsWith(options.prefix)) {
            keys.push(key);
          }
        }
        return { keys };
      }
    };
  }
});

// node_modules/@aparajita/capacitor-secure-storage/dist/esm/native.js
var native_exports = {};
__export(native_exports, {
  SecureStorageNative: () => SecureStorageNative
});
var SecureStorageNative;
var init_native = __esm({
  "node_modules/@aparajita/capacitor-secure-storage/dist/esm/native.js"() {
    init_base();
    SecureStorageNative = class extends SecureStorageBase {
      constructor(capProxy) {
        super();
        const proxy2 = capProxy;
        this.setSynchronizeKeychain = proxy2.setSynchronizeKeychain;
        this.internalGetItem = proxy2.internalGetItem;
        this.internalSetItem = proxy2.internalSetItem;
        this.internalRemoveItem = proxy2.internalRemoveItem;
        this.internalClearItemsWithPrefix = proxy2.internalClearItemsWithPrefix;
        this.internalGetPrefixedKeys = proxy2.internalGetPrefixedKeys;
      }
      // @native
      async setSynchronizeKeychain(_options) {
      }
      // @native
      async internalGetItem(_options) {
        return { data: "" };
      }
      // @native
      async internalSetItem(_options) {
      }
      // @native
      async internalRemoveItem(_options) {
        return { success: true };
      }
      async clear(sync) {
        return this.tryOperation(async () => this.clearItemsWithPrefix({
          prefix: this.prefix,
          sync: sync !== null && sync !== void 0 ? sync : this.sync
        }));
      }
      // @native
      async internalClearItemsWithPrefix(_options) {
      }
      // @native
      async internalGetPrefixedKeys(_options) {
        return { keys: [] };
      }
    };
  }
});

// node_modules/@capacitor/local-notifications/dist/esm/web.js
var web_exports2 = {};
__export(web_exports2, {
  LocalNotificationsWeb: () => LocalNotificationsWeb
});
var LocalNotificationsWeb;
var init_web2 = __esm({
  "node_modules/@capacitor/local-notifications/dist/esm/web.js"() {
    init_dist();
    LocalNotificationsWeb = class extends WebPlugin {
      constructor() {
        super(...arguments);
        this.pending = [];
        this.deliveredNotifications = [];
        this.hasNotificationSupport = () => {
          if (!("Notification" in window) || !Notification.requestPermission) {
            return false;
          }
          if (Notification.permission !== "granted") {
            try {
              new Notification("");
            } catch (e) {
              if (e instanceof Error && e.name === "TypeError") {
                return false;
              }
            }
          }
          return true;
        };
      }
      async getDeliveredNotifications() {
        const deliveredSchemas = [];
        for (const notification of this.deliveredNotifications) {
          const deliveredSchema = {
            title: notification.title,
            id: parseInt(notification.tag),
            body: notification.body
          };
          deliveredSchemas.push(deliveredSchema);
        }
        return {
          notifications: deliveredSchemas
        };
      }
      async removeDeliveredNotifications(delivered) {
        for (const toRemove of delivered.notifications) {
          const found = this.deliveredNotifications.find((n) => n.tag === String(toRemove.id));
          found === null || found === void 0 ? void 0 : found.close();
          this.deliveredNotifications = this.deliveredNotifications.filter(() => !found);
        }
      }
      async removeDeliveredNotificationsById(options) {
        for (const id of options.ids) {
          const found = this.deliveredNotifications.find((n) => n.tag === String(id));
          found === null || found === void 0 ? void 0 : found.close();
          this.deliveredNotifications = this.deliveredNotifications.filter((n) => n !== found);
        }
      }
      async removeAllDeliveredNotifications() {
        for (const notification of this.deliveredNotifications) {
          notification.close();
        }
        this.deliveredNotifications = [];
      }
      async getByIds(options) {
        const ids = options.ids.map((id) => String(id));
        const scheduled = this.pending.filter((n) => ids.includes(String(n.id)));
        const delivered = this.deliveredNotifications.filter((n) => ids.includes(n.tag)).map((n) => this.deliveredToSchema(n));
        return { notifications: [...scheduled, ...delivered] };
      }
      async getAll(options) {
        const scheduled = [...this.pending];
        const delivered = this.deliveredNotifications.map((n) => this.deliveredToSchema(n));
        if ((options === null || options === void 0 ? void 0 : options.state) === "SCHEDULED") {
          return { notifications: scheduled };
        }
        if ((options === null || options === void 0 ? void 0 : options.state) === "TRIGGERED") {
          return { notifications: delivered };
        }
        return { notifications: [...scheduled, ...delivered] };
      }
      deliveredToSchema(notification) {
        return {
          title: notification.title,
          id: parseInt(notification.tag),
          body: notification.body
        };
      }
      async createChannel() {
        throw this.unimplemented("Not implemented on web.");
      }
      async deleteChannel() {
        throw this.unimplemented("Not implemented on web.");
      }
      async listChannels() {
        throw this.unimplemented("Not implemented on web.");
      }
      async schedule(options) {
        if (!this.hasNotificationSupport()) {
          throw this.unavailable("Notifications not supported in this browser.");
        }
        for (const notification of options.notifications) {
          this.sendNotification(notification);
        }
        return {
          notifications: options.notifications.map((notification) => ({
            id: notification.id
          }))
        };
      }
      async update(options) {
        if (!this.hasNotificationSupport()) {
          throw this.unavailable("Notifications not supported in this browser.");
        }
        const updated = [];
        for (const notification of options.notifications) {
          const index = this.pending.findIndex((n) => n.id === notification.id);
          if (index === -1) {
            continue;
          }
          this.pending.splice(index, 1);
          this.sendNotification(notification);
          updated.push(notification);
        }
        return {
          notifications: updated.map((notification) => ({ id: notification.id }))
        };
      }
      async getPending() {
        return {
          notifications: this.pending
        };
      }
      async cancelAll() {
        this.pending = [];
      }
      async registerActionTypes() {
        throw this.unimplemented("Not implemented on web.");
      }
      async cancel(pending) {
        this.pending = this.pending.filter((notification) => !pending.notifications.find((n) => n.id === notification.id));
      }
      async areEnabled() {
        const { display } = await this.checkPermissions();
        return {
          value: display === "granted"
        };
      }
      async changeExactNotificationSetting() {
        throw this.unimplemented("Not implemented on web.");
      }
      async checkExactNotificationSetting() {
        throw this.unimplemented("Not implemented on web.");
      }
      async requestPermissions() {
        if (!this.hasNotificationSupport()) {
          throw this.unavailable("Notifications not supported in this browser.");
        }
        const display = this.transformNotificationPermission(await Notification.requestPermission());
        return { display };
      }
      async checkPermissions() {
        if (!this.hasNotificationSupport()) {
          throw this.unavailable("Notifications not supported in this browser.");
        }
        const display = this.transformNotificationPermission(Notification.permission);
        return { display };
      }
      transformNotificationPermission(permission) {
        switch (permission) {
          case "granted":
            return "granted";
          case "denied":
            return "denied";
          default:
            return "prompt";
        }
      }
      sendPending() {
        var _a;
        const toRemove = [];
        const now = (/* @__PURE__ */ new Date()).getTime();
        for (const notification of this.pending) {
          if (((_a = notification.schedule) === null || _a === void 0 ? void 0 : _a.at) && notification.schedule.at.getTime() <= now) {
            this.buildNotification(notification);
            toRemove.push(notification);
          }
        }
        this.pending = this.pending.filter((notification) => !toRemove.find((n) => n === notification));
      }
      sendNotification(notification) {
        var _a;
        if ((_a = notification.schedule) === null || _a === void 0 ? void 0 : _a.at) {
          const diff = notification.schedule.at.getTime() - (/* @__PURE__ */ new Date()).getTime();
          this.pending.push(notification);
          setTimeout(() => {
            this.sendPending();
          }, diff);
          return;
        }
        this.buildNotification(notification);
      }
      buildNotification(notification) {
        const localNotification = new Notification(notification.title, {
          body: notification.body,
          tag: String(notification.id)
        });
        localNotification.addEventListener("click", this.onClick.bind(this, notification), false);
        localNotification.addEventListener("show", this.onShow.bind(this, notification), false);
        localNotification.addEventListener("close", () => {
          this.deliveredNotifications = this.deliveredNotifications.filter(() => !this);
        }, false);
        this.deliveredNotifications.push(localNotification);
        return localNotification;
      }
      onClick(notification) {
        const data = {
          actionId: "tap",
          notification
        };
        this.notifyListeners("localNotificationActionPerformed", data);
      }
      onShow(notification) {
        this.notifyListeners("localNotificationReceived", notification);
      }
    };
  }
});

// node_modules/@aparajita/capacitor-secure-storage/dist/esm/index.js
init_dist();
init_definitions();
var proxy = registerPlugin("SecureStorage", {
  web: async () => {
    const module = await Promise.resolve().then(() => (init_web(), web_exports));
    return new module.SecureStorageWeb();
  },
  ios: async () => {
    const module = await Promise.resolve().then(() => (init_native(), native_exports));
    return new module.SecureStorageNative(proxy);
  },
  android: async () => {
    const module = await Promise.resolve().then(() => (init_native(), native_exports));
    return new module.SecureStorageNative(proxy);
  }
});

// ../dist/storage/native-key.mjs
var queue = Promise.resolve();
function nativeVaultKey({ account, create = false, secure, isNative, crypto = globalThis.crypto }) {
  if (!isNative) return Promise.reject(Error("Native secure storage is unavailable"));
  if (typeof account !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(account)) return Promise.reject(Error("Invalid account scope"));
  const operation = queue.then(async () => {
    await secure.setKeyPrefix("pillpal.localkeys.v1.");
    await secure.setSynchronize(false);
    const id = `account-${account}`;
    let encoded = await secure.get(id, false, false);
    if (encoded === null) {
      if (!create) throw Error("Device key is missing; existing data cannot be unlocked");
      const generated = crypto.getRandomValues(new Uint8Array(32));
      try {
        encoded = btoa(String.fromCharCode(...generated));
      } finally {
        generated.fill(0);
      }
      await secure.set(id, encoded, false, false, 1);
      if (await secure.get(id, false, false) !== encoded) throw Error("Device key could not be verified");
    }
    if (typeof encoded !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) throw Error("Device key is invalid");
    const raw = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    try {
      return await crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    } finally {
      raw.fill(0);
    }
  });
  queue = operation.catch(() => {
  });
  return operation;
}
function removeNativeVaultKey({ account, secure, isNative }) {
  if (!isNative || typeof account !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(account)) return Promise.reject(Error("Native key removal unavailable"));
  const operation = queue.then(async () => {
    await secure.setKeyPrefix("pillpal.localkeys.v1.");
    await secure.setSynchronize(false);
    await secure.remove(`account-${account}`, false);
    if (await secure.get(`account-${account}`, false, false) !== null) throw Error("Device key removal could not be verified");
  });
  queue = operation.catch(() => {
  });
  return operation;
}
function nativeAccountSessionOperation({ operation, value, secure, isNative }) {
  if (!isNative) return Promise.reject(Error("Native account storage unavailable"));
  const task = queue.then(async () => {
    await secure.setKeyPrefix("pillpal.localkeys.v1.");
    await secure.setSynchronize(false);
    const id = "account-session";
    if (operation === "get") return secure.get(id, false, false);
    if (operation === "set") {
      if (typeof value !== "string" || value.length > 2e4) throw Error("Invalid account session");
      await secure.set(id, value, false, false, 1);
      if (await secure.get(id, false, false) !== value) throw Error("Account session could not be verified");
      return;
    }
    if (operation === "remove") {
      await secure.remove(id, false);
      if (await secure.get(id, false, false) !== null) throw Error("Account session removal failed");
      return;
    }
    throw Error("Invalid account storage operation");
  });
  queue = task.catch(() => {
  });
  return task;
}

// src/bridge.js
init_dist();

// node_modules/@capacitor/local-notifications/dist/esm/index.js
init_dist();

// node_modules/@capacitor/local-notifications/dist/esm/definitions.js
var Weekday;
(function(Weekday2) {
  Weekday2[Weekday2["Sunday"] = 1] = "Sunday";
  Weekday2[Weekday2["Monday"] = 2] = "Monday";
  Weekday2[Weekday2["Tuesday"] = 3] = "Tuesday";
  Weekday2[Weekday2["Wednesday"] = 4] = "Wednesday";
  Weekday2[Weekday2["Thursday"] = 5] = "Thursday";
  Weekday2[Weekday2["Friday"] = 6] = "Friday";
  Weekday2[Weekday2["Saturday"] = 7] = "Saturday";
})(Weekday || (Weekday = {}));

// node_modules/@capacitor/local-notifications/dist/esm/index.js
var LocalNotifications = registerPlugin("LocalNotifications", {
  web: () => Promise.resolve().then(() => (init_web2(), web_exports2)).then((m) => new m.LocalNotificationsWeb())
});

// src/bridge.js
var nativeAvailable = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("LocalNotifications");
async function setNativePlan(notifications, { requestPermission = false } = {}) {
  if (!nativeAvailable()) throw Error("Device reminders require the installed app.");
  let permission = await LocalNotifications.checkPermissions();
  if (permission.display !== "granted" && requestPermission) permission = await LocalNotifications.requestPermissions();
  if (permission.display !== "granted") throw Error("Notification permission was not granted. No reminders were enabled.");
  if (Capacitor.getPlatform() === "android") {
    const exact = await LocalNotifications.checkExactNotificationSetting();
    if (exact.exact_alarm !== "granted") {
      if (!requestPermission) throw Error("Exact alarm permission needs checking in device settings.");
      await LocalNotifications.changeExactNotificationSetting();
      const recheck = await LocalNotifications.checkExactNotificationSetting();
      if (recheck.exact_alarm !== "granted") throw Error("Enable Alarms & reminders in Android settings, then try again.");
    }
  }
  const pending = await LocalNotifications.getPending();
  const own = pending.notifications.filter((x) => x.id >= 71e4 && x.id < 710100);
  if (own.length) await LocalNotifications.cancel({ notifications: own.map((x) => ({ id: x.id })) });
  if (!notifications.length) return { count: 0 };
  try {
    await LocalNotifications.schedule({ notifications: notifications.map((n) => ({ ...n, isExactNotification: true, isExactMandatory: true })) });
  } catch (e) {
    await clearNativePlan();
    throw e;
  }
  const verified = await LocalNotifications.getPending();
  const expected = new Set(notifications.map((n) => n.id));
  const count = verified.notifications.filter((n) => expected.has(n.id)).length;
  if (count !== notifications.length) {
    await clearNativePlan();
    throw Error("The device did not confirm every reminder. Check notification settings.");
  }
  return { count };
}
async function clearNativePlan() {
  if (!nativeAvailable()) return;
  const pending = await LocalNotifications.getPending();
  const own = pending.notifications.filter((x) => x.id >= 71e4 && x.id < 710100);
  if (own.length) await LocalNotifications.cancel({ notifications: own.map((x) => ({ id: x.id })) });
}
async function testNativeReminder() {
  if (!nativeAvailable()) throw Error("This test needs the installed app.");
  const p = await LocalNotifications.requestPermissions();
  if (p.display !== "granted") throw Error("Notification permission was not granted.");
  await LocalNotifications.schedule({ notifications: [{ id: 710099, title: "PillPal test reminder", body: "If you see this after closing the app, the test notification reached this device.", schedule: { at: new Date(Date.now() + 6e4) }, isExactNotification: true, isExactMandatory: true }] });
  return true;
}
function unlockNativeVaultKey(account, create = false) {
  return nativeVaultKey({ account, create, secure: proxy, isNative: Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("SecureStorage") });
}
var nativeStorageAvailable = () => Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("SecureStorage");
function eraseNativeVaultKey(account) {
  return removeNativeVaultKey({ account, secure: proxy, isNative: nativeStorageAvailable() });
}
var nativeAccountSession = {
  get: () => nativeAccountSessionOperation({ operation: "get", secure: proxy, isNative: nativeStorageAvailable() }),
  set: (value) => nativeAccountSessionOperation({ operation: "set", value, secure: proxy, isNative: nativeStorageAvailable() }),
  remove: () => nativeAccountSessionOperation({ operation: "remove", secure: proxy, isNative: nativeStorageAvailable() })
};
export {
  clearNativePlan,
  eraseNativeVaultKey,
  nativeAccountSession,
  nativeAvailable,
  nativeStorageAvailable,
  setNativePlan,
  testNativeReminder,
  unlockNativeVaultKey
};
/*! Bundled license information:

@capacitor/core/dist/index.js:
  (*! Capacitor: https://capacitorjs.com/ - MIT License *)
*/
