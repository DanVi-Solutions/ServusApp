import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const API_DIR = path.join(ROOT_DIR, "apps", "api");
const WEB_DIR = path.join(ROOT_DIR, "apps", "web");
const NEXT_BIN = path.join(
  ROOT_DIR,
  "node_modules",
  "next",
  "dist",
  "bin",
  "next",
);

const ALLOWED_DEV_ORIGINS = [
  "**.lhr.life",
  "**.localhost.run",
  "**.serveo.net",
  "**.serveousercontent.com",
  "**.pinggy.link",
  "**.pinggy-free.link",
].join(",");

const ANSI_REGEX = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
const IGNORED_LHR_HOSTS = new Set([
  "admin.localhost.run",
  "localhost.run",
  "docs.localhost.run",
]);

function isSshErrorLine(line) {
  return /^(?:ssh:|kex_exchange_identification:|permission denied\b|connect to host\b|warning: remote port forwarding failed|packet_write_wait:|broken pipe)/i.test(
    line.trim(),
  );
}

const PROVIDERS = {
  "localhost.run": {
    label: "localhost.run",
    buildArgs: (proxyPort) => [
      "-T",
      "-o",
      "StrictHostKeyChecking=accept-new",
      "-o",
      "ServerAliveInterval=30",
      "-o",
      "ServerAliveCountMax=3",
      "-o",
      "ExitOnForwardFailure=yes",
      "-R",
      `80:127.0.0.1:${proxyPort}`,
      "nokey@localhost.run",
      "--",
      "--output",
      "json",
    ],
    parseLine: (line) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith("{")) return null;
      try {
        const parsed = JSON.parse(trimmed);
        if (!parsed || typeof parsed.address !== "string") return null;
        const addr = parsed.address.trim();
        if (!addr) return null;
        const normalizedHost = addr
          .replace(/^https?:\/\//i, "")
          .replace(/\/.*$/, "")
          .toLowerCase();
        if (IGNORED_LHR_HOSTS.has(normalizedHost)) return null;
        return addr.startsWith("http://") || addr.startsWith("https://")
          ? addr.replace(/^http:\/\//i, "https://")
          : `https://${addr}`;
      } catch {
        return null;
      }
    },
    urlRegex: /https:\/\/[a-z0-9-]+\.lhr\.life\b/i,
  },
  pinggy: {
    label: "Pinggy",
    buildArgs: (proxyPort) => [
      "-T",
      "-p",
      "443",
      "-o",
      "StrictHostKeyChecking=accept-new",
      "-o",
      "ServerAliveInterval=30",
      "-o",
      "ServerAliveCountMax=3",
      "-o",
      "ExitOnForwardFailure=yes",
      "-R",
      `0:127.0.0.1:${proxyPort}`,
      "a.pinggy.io",
    ],
    urlRegex: /https:\/\/[a-z0-9.-]+\.pinggy(?:-free)?\.link\b/i,
  },
  serveo: {
    label: "Serveo",
    buildArgs: (proxyPort) => [
      "-T",
      "-o",
      "StrictHostKeyChecking=accept-new",
      "-o",
      "ServerAliveInterval=30",
      "-o",
      "ServerAliveCountMax=3",
      "-o",
      "ExitOnForwardFailure=yes",
      "-R",
      `80:127.0.0.1:${proxyPort}`,
      "serveo.net",
    ],
    urlRegex:
      /https:\/\/(?!www\.|admin\.|docs\.)[a-z0-9-]+\.(?:serveo\.net|serveousercontent\.com)\b/i,
  },
};

function parsePort(value, fallback) {
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0 || num > 65535) {
    return fallback;
  }
  return num;
}

function parseArgs(argv) {
  const options = {
    provider: "localhost.run",
    apiPort: parsePort(process.env.API_PORT, 3333),
    webPort: parsePort(process.env.WEB_PORT, 3000),
    proxyPort: null,
    noSsh: false,
  };

  for (const arg of argv) {
    if (arg === "--no-ssh") {
      options.noSsh = true;
    } else if (arg.startsWith("--provider=")) {
      options.provider = arg.slice("--provider=".length).trim().toLowerCase();
    } else if (arg.startsWith("--api-port=")) {
      options.apiPort = parsePort(arg.slice("--api-port=".length), -1);
      if (options.apiPort === -1) {
        throw new Error(`Porta da API inválida: ${arg}`);
      }
    } else if (arg.startsWith("--web-port=")) {
      options.webPort = parsePort(arg.slice("--web-port=".length), -1);
      if (options.webPort === -1) {
        throw new Error(`Porta do Web inválida: ${arg}`);
      }
    } else if (arg.startsWith("--proxy-port=")) {
      options.proxyPort = parsePort(arg.slice("--proxy-port=".length), -1);
      if (options.proxyPort === -1) {
        throw new Error(`Porta do proxy inválida: ${arg}`);
      }
    } else {
      throw new Error(`Argumento desconhecido: ${arg}`);
    }
  }

  const validProviders = [...Object.keys(PROVIDERS), "lan"];
  if (!validProviders.includes(options.provider)) {
    throw new Error(
      `Provedor inválido "${options.provider}". Use: ${validProviders.join(", ")}`,
    );
  }

  return options;
}

function isPrivateIpv4(ip) {
  if (ip.startsWith("192.168.") || ip.startsWith("10.")) return true;
  if (ip.startsWith("172.")) {
    const secondOctet = Number(ip.split(".")[1]);
    return secondOctet >= 16 && secondOctet <= 31;
  }
  return false;
}

function interfaceRank(name, ip) {
  const lower = name.toLowerCase();
  const isVirtual = /^(docker|br-|veth|virbr|tun|tap|lo)/.test(lower);
  const isPhysical = /^(wl|en|eth)/.test(lower);
  return (isVirtual ? 10 : isPhysical ? 0 : 5) + (isPrivateIpv4(ip) ? 0 : 3);
}

function getLanIpv4Addresses() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    for (const addr of addrs ?? []) {
      const isIpv4 = addr.family === "IPv4" || addr.family === 4;
      if (!isIpv4 || addr.internal || !addr.address) continue;
      candidates.push({
        ip: addr.address,
        rank: interfaceRank(name, addr.address),
      });
    }
  }

  candidates.sort((a, b) => a.rank - b.rank);
  return [...new Set(candidates.map((c) => c.ip))];
}

function logInfo(message) {
  console.log(`[tunnel] ${message}`);
}

function logError(message) {
  console.error(`[tunnel] ${message}`);
}

function stripAnsi(text) {
  return text.replace(ANSI_REGEX, "");
}

function isApiPath(urlPath = "/") {
  return (
    urlPath === "/_api" ||
    urlPath.startsWith("/_api/") ||
    urlPath.startsWith("/_api?")
  );
}

function rewriteApiPath(urlPath = "/") {
  return urlPath.replace(/^\/_api(?=\/|$|\?)/, "") || "/";
}

function isPortListening(port, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    const finish = (listening) => {
      socket.destroy();
      resolve(listening);
    };
    socket.setTimeout(1000);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

function probeHttpOk(url, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.once("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.once("error", () => resolve(false));
  });
}

function probeAnyHttpResponse(url, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(Boolean(res.statusCode));
    });
    req.once("timeout", () => {
      req.destroy();
      resolve(false);
    });
    req.once("error", () => resolve(false));
  });
}

async function waitForProbe(probeFn, child, { intervalMs, timeoutMs, label }) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) {
      throw new Error(
        `${label} encerrou antes de ficar pronto (código ${child.exitCode}).`,
      );
    }
    if (await probeFn()) {
      return;
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Tempo esgotado aguardando ${label} iniciar.`);
}

function attachPrefixedOutput(child, prefix, { silentStdout = false } = {}) {
  const forward = (stream, writer, suppress) => {
    let remainder = "";
    stream.on("data", (chunk) => {
      remainder += chunk.toString("utf8");
      const lines = remainder.split(/\r?\n/);
      remainder = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        if (!suppress || /error|erro|warn|falha|exception/i.test(line)) {
          writer(`[${prefix}] ${line}\n`);
        }
      }
    });
    stream.on("end", () => {
      if (remainder.trim() && !suppress) {
        writer(`[${prefix}] ${remainder}\n`);
      }
    });
  };

  if (child.stdout) {
    forward(child.stdout, (s) => process.stdout.write(s), silentStdout);
  }
  if (child.stderr) {
    forward(child.stderr, (s) => process.stderr.write(s), false);
  }
}

function buildUpgradeRequestHead(req, webPort) {
  const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`];
  let hasOrigin = false;

  for (let i = 0; i < req.rawHeaders.length; i += 2) {
    const name = req.rawHeaders[i];
    const value = req.rawHeaders[i + 1];
    const lower = name.toLowerCase();

    if (lower === "host") {
      lines.push(`Host: localhost:${webPort}`);
    } else if (lower === "origin") {
      lines.push(`Origin: http://localhost:${webPort}`);
      hasOrigin = true;
    } else {
      lines.push(`${name}: ${value}`);
    }
  }

  if (!hasOrigin) {
    lines.push(`Origin: http://localhost:${webPort}`);
  }

  return `${lines.join("\r\n")}\r\n\r\n`;
}

function createLocalProxy({
  apiPort,
  webPort,
  reusedApi,
  forwardedProto = "https",
}) {
  const server = http.createServer((req, res) => {
    const urlPath = req.url || "/";
    const apiTarget = isApiPath(urlPath);
    const targetPort = apiTarget ? apiPort : webPort;
    const targetPath = apiTarget ? rewriteApiPath(urlPath) : urlPath;

    const headers = { ...req.headers };
    if (apiTarget) {
      headers.host = `127.0.0.1:${apiPort}`;
      delete headers.origin;
      if (reusedApi) {
        delete headers["x-forwarded-for"];
        delete headers.forwarded;
        delete headers["x-real-ip"];
      }
    } else {
      if (!headers["x-forwarded-host"] && headers.host) {
        headers["x-forwarded-host"] = headers.host;
      }
      if (!headers["x-forwarded-proto"]) {
        headers["x-forwarded-proto"] = forwardedProto;
      }
      headers.host = `localhost:${webPort}`;
    }

    req.setTimeout(0);
    res.setTimeout(0);

    const proxyReq = http.request(
      {
        hostname: "127.0.0.1",
        port: targetPort,
        method: req.method,
        path: targetPath,
        headers,
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
        res.flushHeaders();
        proxyRes.pipe(res);
      },
    );

    proxyReq.setTimeout(0);

    const abortUpstream = () => {
      if (!res.writableEnded) {
        proxyReq.destroy();
      }
    };

    res.on("close", abortUpstream);
    req.on("aborted", abortUpstream);

    proxyReq.on("error", () => {
      if (!res.headersSent) {
        res.writeHead(502, {
          "Content-Type": "application/json; charset=utf-8",
        });
        res.end(
          JSON.stringify({
            error: apiTarget
              ? "Falha ao conectar na API local."
              : "Falha ao conectar no servidor Web local.",
          }),
        );
      } else {
        res.destroy();
      }
    });

    req.pipe(proxyReq);
  });

  server.requestTimeout = 0;
  server.headersTimeout = 60_000;
  server.keepAliveTimeout = 65_000;

  server.on("upgrade", (req, clientSocket, head) => {
    if (isApiPath(req.url || "/")) {
      clientSocket.destroy();
      return;
    }

    const upstreamSocket = net.connect(webPort, "127.0.0.1", () => {
      upstreamSocket.write(buildUpgradeRequestHead(req, webPort));
      if (head?.length) {
        upstreamSocket.write(head);
      }
      upstreamSocket.pipe(clientSocket);
      clientSocket.pipe(upstreamSocket);
    });

    const cleanup = () => {
      upstreamSocket.destroy();
      clientSocket.destroy();
    };

    upstreamSocket.on("error", cleanup);
    clientSocket.on("error", cleanup);
    upstreamSocket.on("close", () => clientSocket.destroy());
    clientSocket.on("close", () => upstreamSocket.destroy());
  });

  return server;
}

function listenProxy(
  server,
  { host = "127.0.0.1", port = 0, fallbackToRandomPort = false } = {},
) {
  return new Promise((resolve, reject) => {
    const tryListen = (targetPort, allowFallback) => {
      const onError = (err) => {
        server.removeListener("listening", onListening);
        if (allowFallback && err?.code === "EADDRINUSE") {
          tryListen(0, false);
          return;
        }
        reject(err);
      };

      const onListening = () => {
        server.removeListener("error", onError);
        const address = server.address();
        if (!address || typeof address === "string") {
          reject(new Error("Não foi possível obter a porta do proxy local."));
          return;
        }
        resolve(address.port);
      };

      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(targetPort, host);
    };

    tryListen(port, fallbackToRandomPort && port !== 0);
  });
}

function waitForChildExit(child, timeoutMs = 2500) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.signalCode !== null) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // Ignore already exited child
      }
      resolve();
    }, timeoutMs);

    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function printPublicBanner({ publicUrl, proxyPort, providerLabel }) {
  console.log("");
  console.log(
    "===============================================================",
  );
  console.log("  ServusApp Tunnel pronto para testar em outro dispositivo!");
  console.log(`  Provedor : ${providerLabel}`);
  console.log(`  URL HTTPS: ${publicUrl}`);
  console.log(`  Proxy    : http://127.0.0.1:${proxyPort}`);
  console.log("  Pressione Ctrl+C para encerrar tudo.");
  console.log(
    "===============================================================",
  );
  console.log("");
}

function printLanBanner({ lanIps, proxyPort }) {
  const [primaryIp, ...otherIps] = lanIps;
  console.log("");
  console.log(
    "===============================================================",
  );
  console.log("  ServusApp LAN pronto para testar na mesma rede (Wi-Fi)!");
  console.log("  Provedor : Rede local (LAN / Wi-Fi)");
  console.log(`  URL LAN  : http://${primaryIp}:${proxyPort}`);
  if (otherIps.length > 0) {
    console.log(
      `  Outros IPs: ${otherIps.map((ip) => `http://${ip}:${proxyPort}`).join(", ")}`,
    );
  }
  console.log(`  Local    : http://127.0.0.1:${proxyPort}`);
  console.log(
    "  Nota     : Use o mesmo Wi-Fi. Câmera/QR e Wake Lock podem exigir HTTPS (`make tunnel`).",
  );
  console.log("  Pressione Ctrl+C para encerrar tudo.");
  console.log(
    "===============================================================",
  );
  console.log("");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const isLan = options.provider === "lan";

  if (!options.noSsh && !isLan) {
    const sshCheck = spawnSync("ssh", ["-V"], { stdio: "ignore" });
    if (sshCheck.error?.code === "ENOENT") {
      throw new Error(
        "O cliente OpenSSH ('ssh') não foi encontrado no sistema. Instale o OpenSSH para abrir o túnel.",
      );
    }
  }

  let lanIps = [];
  if (isLan) {
    lanIps = getLanIpv4Addresses();
    if (lanIps.length === 0) {
      throw new Error(
        "Nenhum endereço IP de rede local (Wi-Fi/Ethernet) foi encontrado.",
      );
    }
  }

  if (!fs.existsSync(NEXT_BIN)) {
    throw new Error(
      `Binário do Next.js não encontrado em ${NEXT_BIN}. Rode "make setup" ou "npm install" primeiro.`,
    );
  }

  if (await isPortListening(options.webPort)) {
    throw new Error(
      `A porta ${options.webPort} já está em uso. Pare o "make dev" (ou outro processo na porta ${options.webPort}) antes de iniciar o "make tunnel".`,
    );
  }

  let apiChild = null;
  let webChild = null;
  let sshChild = null;
  let proxyServer = null;
  let urlTimeout = null;
  let shuttingDown = false;

  async function shutdown(exitCode = 0) {
    if (shuttingDown) return;
    shuttingDown = true;
    clearTimeout(urlTimeout);

    logInfo("Encerrando túnel e servidores...");

    const closeProxy = proxyServer
      ? new Promise((resolve) => {
          proxyServer.close(() => resolve());
          proxyServer.closeAllConnections?.();
        })
      : Promise.resolve();

    const children = [sshChild, webChild, apiChild].filter(Boolean);
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) {
        try {
          child.kill("SIGTERM");
        } catch {
          // Ignore kill failure
        }
      }
    }

    await Promise.all([
      closeProxy,
      ...children.map((c) => waitForChildExit(c)),
    ]);
    process.exit(exitCode);
  }

  process.on("SIGINT", () => {
    void shutdown(0);
  });
  process.on("SIGTERM", () => {
    void shutdown(0);
  });

  try {
    let reusedApi = false;
    const apiHealthUrl = `http://127.0.0.1:${options.apiPort}/health`;

    if (await probeHttpOk(apiHealthUrl)) {
      reusedApi = true;
      logInfo(`Reutilizando API já em execução na porta ${options.apiPort}.`);
    } else if (await isPortListening(options.apiPort)) {
      throw new Error(
        `A porta ${options.apiPort} já está ocupada por outro serviço que não respondeu em /health.`,
      );
    } else {
      logInfo(`Iniciando API na porta ${options.apiPort}...`);
      const apiArgs = [
        ...(typeof globalThis.Temporal === "undefined"
          ? ["--harmony-temporal"]
          : []),
        "--watch",
        "--env-file-if-exists=.env",
        "src/server.js",
      ];
      apiChild = spawn(process.execPath, apiArgs, {
        cwd: API_DIR,
        env: {
          ...process.env,
          PORT: String(options.apiPort),
          TRUST_PROXY: "1",
        },
        stdio: ["ignore", "pipe", "pipe"],
      });
      attachPrefixedOutput(apiChild, "api", { silentStdout: true });

      await waitForProbe(() => probeHttpOk(apiHealthUrl), apiChild, {
        intervalMs: 300,
        timeoutMs: 30_000,
        label: "API",
      });
      logInfo(`API pronta em http://127.0.0.1:${options.apiPort}.`);
    }

    logInfo(`Iniciando Web (Next.js) na porta ${options.webPort}...`);
    webChild = spawn(
      process.execPath,
      [
        NEXT_BIN,
        "dev",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(options.webPort),
      ],
      {
        cwd: WEB_DIR,
        env: {
          ...process.env,
          NEXT_PUBLIC_API_HOST: "/_api",
          SERVUS_API_PORT: String(options.apiPort),
          NEXT_ALLOWED_DEV_ORIGINS: isLan
            ? [ALLOWED_DEV_ORIGINS, ...lanIps].join(",")
            : ALLOWED_DEV_ORIGINS,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    attachPrefixedOutput(webChild, "web", { silentStdout: true });

    await waitForProbe(
      () => probeAnyHttpResponse(`http://127.0.0.1:${options.webPort}/`),
      webChild,
      {
        intervalMs: 500,
        timeoutMs: 60_000,
        label: "Web",
      },
    );
    logInfo(`Web pronto em http://127.0.0.1:${options.webPort}.`);

    proxyServer = createLocalProxy({
      apiPort: options.apiPort,
      webPort: options.webPort,
      reusedApi,
      forwardedProto: isLan ? "http" : "https",
    });
    const proxyHost = isLan ? "0.0.0.0" : "127.0.0.1";
    const desiredProxyPort = options.proxyPort ?? (isLan ? 3080 : 0);
    const proxyPort = await listenProxy(proxyServer, {
      host: proxyHost,
      port: desiredProxyPort,
      fallbackToRandomPort: isLan && options.proxyPort === null,
    });
    logInfo(`Proxy reverso local ativo em http://${proxyHost}:${proxyPort}.`);

    const exitWatcher = (name) => (code, signal) => {
      if (shuttingDown) return;
      logError(
        `${name} encerrou inesperadamente (código=${code ?? "null"}, sinal=${signal ?? "null"}).`,
      );
      void shutdown(1);
    };

    if (apiChild) {
      apiChild.once("exit", exitWatcher("API"));
    }
    webChild.once("exit", exitWatcher("Web"));

    if (isLan) {
      printLanBanner({ lanIps, proxyPort });
      return;
    }

    if (options.noSsh) {
      logInfo(
        `Modo --no-ssh ativo. Acesse localmente via proxy em http://127.0.0.1:${proxyPort}`,
      );
      return;
    }

    const provider = PROVIDERS[options.provider];
    logInfo(`Abrindo túnel HTTPS via ${provider.label}...`);

    sshChild = spawn("ssh", provider.buildArgs(proxyPort), {
      stdio: ["ignore", "pipe", "pipe"],
    });

    let foundUrl = null;
    let sshBuffer = "";
    const lineRemainders = { stdout: "", stderr: "" };

    urlTimeout = setTimeout(() => {
      if (!foundUrl && !shuttingDown) {
        logInfo(
          `Ainda aguardando a URL pública de ${provider.label}... Se demorar ou a rede bloquear a porta 22, teste \`make tunnel PROVIDER=pinggy\` (porta 443) ou \`make tunnel PROVIDER=serveo\`.`,
        );
      }
    }, 15_000);
    urlTimeout.unref?.();

    const notifyFoundUrl = (publicUrl) => {
      if (foundUrl) return;
      foundUrl = publicUrl;
      clearTimeout(urlTimeout);
      printPublicBanner({
        publicUrl: foundUrl,
        proxyPort,
        providerLabel: provider.label,
      });
    };

    const inspectSshStream = (streamKey, chunk) => {
      const clean = stripAnsi(chunk.toString("utf8"));
      sshBuffer = `${sshBuffer}${clean}`.slice(-8192);

      lineRemainders[streamKey] += clean;
      const lines = lineRemainders[streamKey].split(/\r?\n/);
      lineRemainders[streamKey] = lines.pop() ?? "";

      for (const line of lines) {
        if (!foundUrl && provider.parseLine) {
          const parsedUrl = provider.parseLine(line);
          if (parsedUrl) {
            notifyFoundUrl(parsedUrl);
          }
        }
        if (streamKey === "stderr" && !foundUrl && isSshErrorLine(line)) {
          logError(`[ssh] ${line.trim()}`);
        }
      }

      if (!foundUrl) {
        const match = sshBuffer.match(provider.urlRegex);
        if (match) {
          notifyFoundUrl(match[0]);
        }
      }
    };

    sshChild.stdout?.on("data", (chunk) => inspectSshStream("stdout", chunk));
    sshChild.stderr?.on("data", (chunk) => inspectSshStream("stderr", chunk));

    sshChild.once("exit", (code, signal) => {
      clearTimeout(urlTimeout);
      if (shuttingDown) return;
      if (!foundUrl) {
        logError(
          `Não foi possível abrir o túnel com ${provider.label} (código=${code ?? "null"}, sinal=${signal ?? "null"}).`,
        );
        logError(
          "Dica: se a rede bloquear a porta 22, tente `make tunnel PROVIDER=pinggy` (usa porta 443) ou `make tunnel PROVIDER=serveo`.",
        );
      } else {
        logError(
          `Túnel ${provider.label} desconectado (código=${code ?? "null"}, sinal=${signal ?? "null"}).`,
        );
      }
      void shutdown(1);
    });
  } catch (err) {
    logError(err instanceof Error ? err.message : String(err));
    await shutdown(1);
  }
}

await main();
