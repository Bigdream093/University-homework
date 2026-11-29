const fs = require("node:fs");
const path = require("node:path");
const { createHash, createPublicKey, verify } = require("node:crypto");
const { buildInfo } = require("../../build-info.cjs");

const root = path.resolve(__dirname, "../../..");
const desktopRoot = path.resolve(__dirname, "..");
const releaseRoot = path.resolve(root, "../release/1.8.6");
const roles = [
  {
    key: "teacher",
    label: "教师端",
    product: "墨痕教师端",
    target: "teacher-win",
  },
  {
    key: "student",
    label: "学生端",
    product: "墨痕学生端",
    target: "student-win",
  },
];

function sha256(file) {
  const hash = createHash("sha256");
  const fd = fs.openSync(file, "r");
  const buffer = Buffer.alloc(1024 * 1024);
  try {
    let count;
    while ((count = fs.readSync(fd, buffer, 0, buffer.length, null)) > 0)
      hash.update(buffer.subarray(0, count));
    return hash.digest("hex");
  } finally {
    fs.closeSync(fd);
  }
}

function findArtifact(directory, predicate, description) {
  const file = fs.readdirSync(directory).find(predicate);
  if (!file)
    throw new Error(`Tauri 构建产物缺失：${description}（${directory}）`);
  const full = path.join(directory, file);
  if (!fs.statSync(full).size) throw new Error(`Tauri 构建产物为空：${file}`);
  return full;
}

function verifyUpdaterSignature(installer, signatureFile, version = "1.8.6") {
  const config = JSON.parse(
    fs.readFileSync(
      path.join(desktopRoot, "src-tauri/tauri.conf.json"),
      "utf8",
    ),
  );
  const publicLines = Buffer.from(config.plugins.updater.pubkey, "base64")
    .toString("utf8")
    .trim()
    .split(/\r?\n/);
  const publicBytes = Buffer.from(publicLines[1], "base64");
  const signatureLines = Buffer.from(
    fs.readFileSync(signatureFile, "utf8").trim(),
    "base64",
  )
    .toString("utf8")
    .trim()
    .split(/\r?\n/);
  const signatureBytes = Buffer.from(signatureLines[1], "base64");
  if (
    publicBytes.length !== 42 ||
    signatureBytes.length !== 74 ||
    !publicBytes.subarray(2, 10).equals(signatureBytes.subarray(2, 10))
  )
    throw new Error("Tauri 更新签名与配置公钥不匹配");
  const key = createPublicKey({
    key: Buffer.concat([
      Buffer.from("302a300506032b6570032100", "hex"),
      publicBytes.subarray(10),
    ]),
    format: "der",
    type: "spki",
  });
  const contents = fs.readFileSync(installer);
  const algorithm = signatureBytes.subarray(0, 2).toString("ascii");
  if (!["ED", "Ed"].includes(algorithm))
    throw new Error("不支持的 Tauri 更新签名算法");
  const message =
    algorithm === "ED"
      ? createHash("blake2b512").update(contents).digest()
      : contents;
  const signature = signatureBytes.subarray(10);
  const trustedComment = signatureLines[2]?.replace(/^trusted comment: /, "");
  if (
    !trustedComment?.split("\t").includes(`version:${version}`) ||
    !verify(null, message, key, signature) ||
    !verify(
      null,
      Buffer.concat([signature, Buffer.from(trustedComment)]),
      key,
      Buffer.from(signatureLines[3], "base64"),
    )
  )
    throw new Error("Tauri 安装包、更新签名或签名版本校验失败");
}

function createRoleFiles(role, stage) {
  const bundleDir = path.join(
    desktopRoot,
    "src-tauri/target/release/bundle/nsis",
  );
  const installer = findArtifact(
    bundleDir,
    (name) => name.includes(role.product) && /setup\.exe$/i.test(name),
    `${role.label}安装程序`,
  );
  const signature = `${installer}.sig`;
  if (!fs.existsSync(signature) || !fs.statSync(signature).size)
    throw new Error(
      `缺少 ${role.label} Tauri 更新签名。请设置 TAURI_SIGNING_PRIVATE_KEY 后重新构建。`,
    );
  verifyUpdaterSignature(installer, signature);

  const installerName = `墨痕${role.label}-Setup-1.8.6.exe`;
  const signatureName = `${installerName}.sig`;
  const files = [
    [installer, installerName],
    [signature, signatureName],
  ];
  for (const [source, name] of files)
    fs.copyFileSync(source, path.join(stage, name));

  const publicUrl = `http://nas.local:34567/update/${role.key}/win-x64/${encodeURIComponent(installerName)}`;
  fs.writeFileSync(
    path.join(stage, "latest.json"),
    `${JSON.stringify(
      {
        version: "1.8.6",
        notes:
          "Tauri 客户端。请先卸载 Electron 版再安装；首次切换桌面框架需手动安装。",
        platforms: {
          "windows-x86_64": {
            signature: fs.readFileSync(signature, "utf8").trim(),
            url: publicUrl,
          },
        },
      },
      null,
      2,
    )}\n`,
  );
  return {
    key: role.key,
    files: [...files.map(([, name]) => name), "latest.json"],
    installerSha256: sha256(installer),
  };
}

function replaceRoleFiles(role, stagedFiles, stage) {
  const desktopDir = path.join(releaseRoot, "desktop", role.key, "win-x64");
  const updateDir = path.join(releaseRoot, "update", role.key, "win-x64");
  const stale = new RegExp(
    `^墨痕${role.label}-(?:Setup|Update)-1\\.8\\.6\\.(?:exe(?:\\.sig)?|nsis\\.zip(?:\\.sig)?)$`,
  );
  for (const directory of [desktopDir, updateDir]) {
    fs.mkdirSync(directory, { recursive: true });
    for (const name of fs.readdirSync(directory)) {
      if (
        stale.test(name) ||
        name === "latest.yml" ||
        name.endsWith(".blockmap")
      )
        fs.rmSync(path.join(directory, name), { force: true });
    }
    for (const name of stagedFiles)
      fs.copyFileSync(path.join(stage, name), path.join(directory, name));
  }
}

function collectReleaseFiles(directory) {
  const files = [];
  function walk(current, relative = "") {
    for (const name of fs.readdirSync(current).sort()) {
      const full = path.join(current, name);
      const key = path.posix.join(relative, name);
      const stat = fs.lstatSync(full);
      if (stat.isSymbolicLink())
        throw new Error(`发布目录不能包含符号链接：${key}`);
      if (stat.isDirectory()) walk(full, key);
      else if (
        stat.isFile() &&
        !["release-manifest.json", "SHA256SUMS.txt"].includes(key)
      )
        files.push({ path: key, bytes: stat.size, sha256: sha256(full) });
    }
  }
  walk(directory);
  return files;
}

function updateReleaseManifest(nativeVerified) {
  const manifestPath = path.join(releaseRoot, "release-manifest.json");
  const previous = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const desktop = buildInfo(root, "desktop");
  const files = collectReleaseFiles(releaseRoot);
  const targets = ["server", "teacher-win", "student-win"];
  const present = (name) =>
    files.some((file) => path.posix.basename(file.path) === name);
  const components = {
    server: { version: previous.source.version, status: "included" },
    "teacher-win": {
      version: desktop.version,
      status: present(`墨痕教师端-Setup-${desktop.version}.exe`)
        ? "included"
        : "not-built",
    },
    "student-win": {
      version: desktop.version,
      status: present(`墨痕学生端-Setup-${desktop.version}.exe`)
        ? "included"
        : "not-built",
    },
    "student-mac": { version: desktop.version, status: "not-built" },
  };
  for (const target of targets)
    if (components[target].status !== "included")
      throw new Error(`发布目录缺少组件：${target}`);
  const next = {
    ...previous,
    desktop,
    delivery: "selected-components",
    targets,
    components,
    compatibility: {
      status: "partial",
      evidence: [
        ...(previous.compatibility?.evidence || []).filter(
          (value) =>
            !/Windows x64 fresh|Tauri|Teacher and student/i.test(value),
        ),
        "Teacher and student Windows x64 installers rebuilt with Tauri 2; installed upgrade remains untested",
        ...(nativeVerified
          ? [
              "Tauri teacher and student native setup, credentials, download pause/resume/cancel and byte integrity passed",
            ]
          : []),
      ],
    },
    validation: {
      ...(previous.validation || {}),
      installed_desktop_upgrade: "not-tested",
      fresh_desktop_install: "not-tested",
      native_desktop_runtime: nativeVerified
        ? "student-and-teacher-passed"
        : "not-tested",
    },
    files,
  };
  fs.writeFileSync(manifestPath, `${JSON.stringify(next, null, 2)}\n`);
  fs.writeFileSync(
    path.join(releaseRoot, "SHA256SUMS.txt"),
    `${files.map((file) => `${file.sha256}  ${file.path}`).join("\n")}\n`,
  );
}

function main() {
  if (!fs.existsSync(releaseRoot))
    throw new Error(`找不到发布目录：${releaseRoot}`);
  const stageRoot = fs.mkdtempSync(
    path.join(path.dirname(releaseRoot), ".tauri-stage-"),
  );
  try {
    const staged = [];
    for (const role of roles) {
      const stage = path.join(stageRoot, role.key);
      fs.mkdirSync(stage);
      const result = createRoleFiles(role, stage);
      staged.push({
        role,
        stage,
        files: result.files,
        installerSha256: result.installerSha256,
      });
    }
    const validationPath = path.join(releaseRoot, "TAURI-VALIDATION.json");
    let nativeVerified = false;
    if (fs.existsSync(validationPath)) {
      const validation = JSON.parse(fs.readFileSync(validationPath, "utf8"));
      nativeVerified = staged.every(({ role, installerSha256 }) => {
        const artifact = validation.artifacts?.[role.key];
        return (
          artifact?.sha256 === installerSha256 &&
          artifact.native_smoke?.role === role.key &&
          [
            "setup",
            "earlyBridge",
            "credentials",
            "pauseResume",
            "byteIntegrity",
            "cancelPaused",
            "roleGate",
          ].every((key) => artifact.native_smoke[key] === true)
        );
      });
      if (!nativeVerified)
        throw new Error("Tauri 原生验证记录与本次安装包不匹配，请重新验证两端");
    }
    for (const { role, stage, files } of staged)
      replaceRoleFiles(role, files, stage);
    updateReleaseManifest(nativeVerified);
    console.log(
      "Tauri 教师端、学生端安装包及签名更新文件已写入 release/1.8.6。",
    );
  } finally {
    fs.rmSync(stageRoot, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { verifyUpdaterSignature };
