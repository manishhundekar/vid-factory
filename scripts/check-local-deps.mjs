import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const PROJECT_ROOT = path.resolve(path.dirname(__filename), "..");
const WORKER_DIR = path.join(PROJECT_ROOT, "worker");

const args = new Set(process.argv.slice(2));
const INSTALL_MODE = args.has("--install");
const FORCE_LOCAL = args.has("--force-local") || INSTALL_MODE;
const INSTALL_OPTIONAL = args.has("--all");

function parseEnvFile(filePath) {
  const out = {};
  if (!fs.existsSync(filePath)) return out;
  const content = fs.readFileSync(filePath, "utf-8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) out[key] = val;
  }
  return out;
}

function loadMergedEnv() {
  const dotEnv = parseEnvFile(path.join(PROJECT_ROOT, ".env"));
  const dotEnvLocal = parseEnvFile(path.join(PROJECT_ROOT, ".env.local"));
  return {
    ...dotEnv,
    ...dotEnvLocal,
    ...process.env,
  };
}

function probe(cmd, cmdArgs, cwd = PROJECT_ROOT) {
  const res = spawnSync(cmd, cmdArgs, {
    cwd,
    encoding: "utf-8",
    shell: false,
    windowsHide: true,
  });
  return {
    ok: res.status === 0 && !res.error,
    stdout: (res.stdout || "").trim(),
    stderr: (res.stderr || "").trim(),
    error: res.error?.message || null,
  };
}

function findPython(env) {
  const candidates = [];
  if (env.LOCAL_PYTHON_BIN?.trim()) {
    candidates.push({ cmd: env.LOCAL_PYTHON_BIN.trim(), prefixArgs: [] });
  }

  const venvPaths = [
    path.join(WORKER_DIR, ".venv", "Scripts", "python.exe"),
    path.join(WORKER_DIR, ".venv", "bin", "python"),
    path.join(PROJECT_ROOT, ".venv", "Scripts", "python.exe"),
    path.join(PROJECT_ROOT, ".venv", "bin", "python"),
  ];
  for (const vp of venvPaths) {
    if (fs.existsSync(vp)) {
      candidates.push({ cmd: vp, prefixArgs: [] });
    }
  }

  if (process.platform === "win32") {
    candidates.push({ cmd: "python", prefixArgs: [] });
    candidates.push({ cmd: "py", prefixArgs: ["-3"] });
    candidates.push({ cmd: "python3", prefixArgs: [] });
  } else {
    candidates.push({ cmd: "python3", prefixArgs: [] });
    candidates.push({ cmd: "python", prefixArgs: [] });
  }

  let firstWorking = null;
  for (const c of candidates) {
    const ver = probe(c.cmd, [...c.prefixArgs, "--version"], WORKER_DIR);
    if (!ver.ok) continue;
    const versionText = ver.stdout || ver.stderr;
    if (!firstWorking) firstWorking = { ...c, version: versionText };
    const hasCore = probe(
      c.cmd,
      [...c.prefixArgs, "-c", "import faster_whisper, librosa, soundfile, numpy"],
      WORKER_DIR
    );
    if (hasCore.ok) {
      return { ...c, version: versionText };
    }
  }
  return firstWorking;
}

const REQUIRED_PY_PACKAGES = [
  { moduleName: "kokoro_onnx", pipName: "kokoro-onnx" },
  { moduleName: "faster_whisper", pipName: "faster-whisper" },
  { moduleName: "librosa", pipName: "librosa" },
  { moduleName: "soundfile", pipName: "soundfile" },
  { moduleName: "numpy", pipName: "numpy" },
];

const OPTIONAL_PY_PACKAGES = [
  { moduleName: "transformers", pipName: "transformers", note: "Kannada MMS/Indic TTS" },
  { moduleName: "torch", pipName: "torch", note: "Kannada MMS/Indic TTS" },
];

function checkPythonModules(py, pkgList) {
  if (!py) return pkgList.map((p) => ({ ...p, installed: false }));
  const names = pkgList.map((p) => p.moduleName);
  const script = [
    "import importlib.util, json, sys",
    "mods = sys.argv[1:]",
    "print(json.dumps({m: importlib.util.find_spec(m) is not None for m in mods}))",
  ].join("; ");
  const res = probe(py.cmd, [...py.prefixArgs, "-c", script, ...names], WORKER_DIR);
  if (!res.ok) {
    return pkgList.map((p) => ({ ...p, installed: false }));
  }
  try {
    const map = JSON.parse(res.stdout);
    return pkgList.map((p) => ({ ...p, installed: Boolean(map[p.moduleName]) }));
  } catch {
    return pkgList.map((p) => ({ ...p, installed: false }));
  }
}

function runInteractive(cmd, cmdArgs, cwd) {
  console.log(`\n> ${cmd} ${cmdArgs.join(" ")}`);
  const res = spawnSync(cmd, cmdArgs, {
    cwd,
    stdio: "inherit",
    shell: false,
    windowsHide: false,
  });
  return res.status === 0 && !res.error;
}

function getFfmpegInstallHint() {
  if (process.platform === "win32") {
    return "winget install Gyan.FFmpeg  (then restart your terminal)";
  }
  if (process.platform === "darwin") {
    return "brew install ffmpeg";
  }
  return "sudo apt-get update && sudo apt-get install -y ffmpeg";
}

function main() {
  const env = loadMergedEnv();

  if (env.SKIP_LOCAL_CHECK === "1" && !FORCE_LOCAL) {
    console.log("[preflight] SKIP_LOCAL_CHECK=1 — skipping dependency checks.");
    process.exit(0);
  }

  // Always check Node version + root web dependencies
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  const hasRootNext = fs.existsSync(path.join(PROJECT_ROOT, "node_modules", "next"));
  const hasRootGenAi = fs.existsSync(
    path.join(PROJECT_ROOT, "node_modules", "@google", "genai")
  );

  if (nodeMajor < 18) {
    console.error(
      `[preflight] ERROR: Node.js 18+ is required (found v${process.versions.node}).`
    );
    process.exit(1);
  }

  const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";

  if (!hasRootNext || !hasRootGenAi) {
    if (INSTALL_MODE) {
      console.log("[setup:local] Installing root web dependencies...");
      if (!runInteractive(npmCmd, ["install"], PROJECT_ROOT)) {
        console.error("[setup:local] Root npm install failed.");
        process.exit(1);
      }
    } else {
      console.error(
        "[preflight] Missing web app dependencies in node_modules/. Run: npm install"
      );
      process.exit(1);
    }
  }

  const localRender =
    String(env.LOCAL_RENDER || "false").trim().toLowerCase() === "true";

  if (!localRender && !FORCE_LOCAL) {
    console.log(
      "[preflight] Web packages OK (LOCAL_RENDER=false — skipping local render worker checks)."
    );
    process.exit(0);
  }

  console.log("\n=== Reel Factory · Local Render Prerequisite Check ===");

  // Optional auto-install flow (npm run setup:local)
  if (INSTALL_MODE) {
    const hasWorkerHf = fs.existsSync(
      path.join(WORKER_DIR, "node_modules", "hyperframes")
    );
    const hasWorkerRemotion = fs.existsSync(
      path.join(WORKER_DIR, "node_modules", "remotion")
    );
    if (!hasWorkerHf || !hasWorkerRemotion) {
      console.log("[setup:local] Installing worker Node.js packages (HyperFrames + Remotion)...");
      runInteractive(npmCmd, ["--prefix", "worker", "install"], PROJECT_ROOT);
    }

    let py = findPython(env);
    if (py) {
      const pyStatus = checkPythonModules(py, REQUIRED_PY_PACKAGES);
      const missingPip = pyStatus
        .filter((p) => !p.installed)
        .map((p) => p.pipName);
      if (INSTALL_OPTIONAL) {
        const optStatus = checkPythonModules(py, OPTIONAL_PY_PACKAGES);
        for (const opt of optStatus) {
          if (!opt.installed) missingPip.push(opt.pipName);
        }
      }
      if (missingPip.length > 0) {
        console.log(
          `[setup:local] Installing Python packages (${missingPip.join(", ")})...`
        );
        const ok = runInteractive(
          py.cmd,
          [...py.prefixArgs, "-m", "pip", "install", ...missingPip],
          WORKER_DIR
        );
        if (!ok) {
          // Retry with a dedicated worker/.venv if system Python is externally managed (PEP 668)
          const venvDir = path.join(WORKER_DIR, ".venv");
          console.log(
            "[setup:local] System pip install failed — creating isolated worker/.venv..."
          );
          if (runInteractive(py.cmd, [...py.prefixArgs, "-m", "venv", venvDir], WORKER_DIR)) {
            const venvPy =
              process.platform === "win32"
                ? path.join(venvDir, "Scripts", "python.exe")
                : path.join(venvDir, "bin", "python");
            runInteractive(venvPy, ["-m", "pip", "install", ...missingPip], WORKER_DIR);
          }
        }
      }
    }
  }

  // Final verification pass
  const missing = [];
  const warnings = [];

  console.log(`  [OK] Node.js v${process.versions.node}`);
  console.log("  [OK] Root web packages (node_modules)");

  // 1. Worker Node packages
  const hasWorkerHf = fs.existsSync(
    path.join(WORKER_DIR, "node_modules", "hyperframes")
  );
  const hasWorkerRemotion = fs.existsSync(
    path.join(WORKER_DIR, "node_modules", "remotion")
  );
  if (hasWorkerHf && hasWorkerRemotion) {
    console.log("  [OK] Worker Node packages (worker/node_modules: hyperframes, remotion)");
  } else {
    console.log("  [MISSING] Worker Node packages (worker/node_modules)");
    missing.push({
      name: "Worker Node packages (hyperframes, remotion)",
      fix: "npm run setup:local   (or: npm --prefix worker install)",
    });
  }

  // 2. FFmpeg
  const ffmpegProbe = probe("ffmpeg", ["-version"]);
  if (ffmpegProbe.ok) {
    const firstLine = ffmpegProbe.stdout.split(/\r?\n/)[0] || "ffmpeg";
    console.log(`  [OK] FFmpeg (${firstLine})`);
  } else {
    console.log("  [MISSING] FFmpeg (not found on PATH)");
    missing.push({
      name: "FFmpeg",
      fix: getFfmpegInstallHint(),
    });
  }

  // 3. Python 3 + Required Python packages
  const py = findPython(env);
  if (!py) {
    console.log("  [MISSING] Python 3.10+ (python / python3 / py not found on PATH)");
    missing.push({
      name: "Python 3.10+",
      fix:
        process.platform === "win32"
          ? "winget install Python.Python.3.11  (check 'Add python.exe to PATH')"
          : "Install Python 3.10+ from https://python.org",
    });
  } else {
    console.log(`  [OK] Python (${py.cmd} -> ${py.version})`);
    const reqStatus = checkPythonModules(py, REQUIRED_PY_PACKAGES);
    const missingPy = reqStatus.filter((p) => !p.installed);
    if (missingPy.length === 0) {
      console.log(
        `  [OK] Required Python packages (${REQUIRED_PY_PACKAGES.map((p) => p.pipName).join(", ")})`
      );
    } else {
      const pipList = missingPy.map((p) => p.pipName).join(" ");
      console.log(`  [MISSING] Python packages: ${pipList}`);
      missing.push({
        name: `Python packages (${pipList})`,
        fix: `npm run setup:local   (or: ${py.cmd} ${py.prefixArgs.join(" ")} -m pip install ${pipList})`.replace(
          /\s+/g,
          " "
        ),
      });
    }

    const optStatus = checkPythonModules(py, OPTIONAL_PY_PACKAGES);
    const missingOpt = optStatus.filter((p) => !p.installed);
    if (missingOpt.length > 0) {
      warnings.push(
        `Optional Kannada TTS packages not installed (${missingOpt
          .map((p) => p.pipName)
          .join(", ")}). Hindi & English Kokoro voices work without them; install later with: npm run setup:local -- --all`
      );
    } else {
      console.log("  [OK] Optional Kannada TTS packages (transformers, torch)");
    }
  }

  // 4. GEMINI_API_KEY check (warn only, don't block starting dev server)
  if (env.GEMINI_API_KEY?.trim()) {
    console.log("  [OK] GEMINI_API_KEY configured");
  } else {
    warnings.push(
      "GEMINI_API_KEY is not set in .env or .env.local (required for script generation)."
    );
  }

  if (warnings.length > 0) {
    console.log("\nNotes:");
    for (const w of warnings) {
      console.log(`  - ${w}`);
    }
  }

  if (missing.length > 0) {
    console.error("\nMissing required local render packages:");
    for (const item of missing) {
      console.error(`  • ${item.name}`);
      console.error(`    Fix: ${item.fix}`);
    }
    console.error(
      "\nTip: Run 'npm run setup:local' to install Node & Python worker packages automatically."
    );
    console.error(
      "     Or bypass this check once with: SKIP_LOCAL_CHECK=1 npm run dev\n"
    );
    process.exit(1);
  }

  console.log("\n[preflight] All required local render packages are ready!\n");
}

main();
