import { posix as path } from "node:path";
import { ts } from "ts-morph";

// Resolve against indexed files only. Never load plugins or read the server filesystem.
export function createResolver(files: { path: string; content: string }[]) {
  const sources = new Map(files.map((f) => ["/" + f.path, f.content]));
  const host: ts.ModuleResolutionHost = {
    getCurrentDirectory: () => "/",
    fileExists: (file) => sources.has(file),
    readFile: (file) => sources.get(file),
  };
  const cache = new Map<string, ts.CompilerOptions>();
  function options(dir: string): ts.CompilerOptions {
    const found = cache.get(dir);
    if (found) return found;
    const config = ["tsconfig.json", "jsconfig.json"]
      .map((name) => path.join(dir, name))
      .find((p) => sources.has(p));
    let result: ts.CompilerOptions;
    if (config) {
      const raw = ts.parseConfigFileTextToJson(config, sources.get(config)!)
        .config?.compilerOptions;
      const converted = ts.convertCompilerOptionsFromJson(
        { baseUrl: raw?.baseUrl, paths: raw?.paths },
        dir,
      ).options;
      result = {
        allowJs: true,
        moduleResolution: ts.ModuleResolutionKind.Bundler,
        resolveJsonModule: true,
      };
      if (typeof converted.baseUrl === "string")
        result.baseUrl = converted.baseUrl;
      if (
        converted.paths &&
        typeof converted.paths === "object" &&
        !Array.isArray(converted.paths)
      ) {
        result.paths = Object.fromEntries(
          Object.entries(converted.paths)
            .filter(
              ([k, v]) =>
                k.split("*").length <= 2 &&
                Array.isArray(v) &&
                v.every((x) => typeof x === "string"),
            )
            .map(([k, v]) => [
              k,
              v.map((x) => path.resolve(result.baseUrl ?? dir, x)),
            ]),
        );
      }
    } else
      result =
        dir === "/"
          ? { allowJs: true, moduleResolution: ts.ModuleResolutionKind.Bundler }
          : options(path.dirname(dir));
    cache.set(dir, result);
    return result;
  }
  return (from: string, spec: string) => {
    const file = "/" + from;
    const dir = path.dirname(file);
    const resolved = ts.resolveModuleName(spec, file, options(dir), host)
      .resolvedModule?.resolvedFileName;
    if (resolved && sources.has(resolved)) return resolved.slice(1);
    const asset = path.resolve(dir, spec);
    return spec.startsWith(".") && sources.has(asset) ? asset.slice(1) : null;
  };
}
