import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { exec } from 'child_process';
import { loadMixArchives, MixArchive } from './mix-reader.js';

const app = express();
const PORT = 3001;

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');

// Detect OpenRA content directory
function getContentDir(modId: string): string {
	if (process.platform === 'darwin') {
		return path.join(os.homedir(), 'Library', 'Application Support', 'OpenRA', 'Content', modId, 'v2');
	} else if (process.platform === 'win32') {
		return path.join(process.env.APPDATA ?? '', 'OpenRA', 'Content', modId, 'v2');
	}
	return path.join(os.homedir(), '.openra', 'Content', modId, 'v2');
}

// Cache loaded MIX archives per mod
const mixCache = new Map<string, MixArchive[]>();
function getMixArchives(modId: string): MixArchive[] {
	if (mixCache.has(modId)) return mixCache.get(modId)!;
	const contentDir = getContentDir(modId);
	console.log(`Loading MIX archives from: ${contentDir}`);
	const archives = loadMixArchives(contentDir);
	console.log(`Loaded ${archives.length} MIX archives (${archives.reduce((s, a) => s + a.entryCount, 0)} total entries)`);
	mixCache.set(modId, archives);
	return archives;
}

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
	res.json({ ok: true, repoRoot: REPO_ROOT });
});

app.get('/api/mod/:modId/manifest', (req, res) => {
	const filePath = path.join(REPO_ROOT, 'mods', req.params.modId, 'mod.yaml');
	if (!fs.existsSync(filePath)) {
		res.status(404).json({ error: `Mod '${req.params.modId}' not found` });
		return;
	}
	res.type('text/plain').send(fs.readFileSync(filePath, 'utf-8'));
});

app.get('/api/mod/:modId/file/*', (req, res) => {
	const relativePath = (req.params as unknown as Record<string, string>)[0];
	const filePath = path.join(REPO_ROOT, 'mods', req.params.modId, relativePath);

	const resolved = path.resolve(filePath);
	const modDir = path.resolve(REPO_ROOT, 'mods', req.params.modId);
	if (!resolved.startsWith(modDir)) {
		res.status(403).json({ error: 'Path traversal not allowed' });
		return;
	}

	if (!fs.existsSync(filePath)) {
		const commonPath = path.join(REPO_ROOT, 'mods', 'common', relativePath);
		if (fs.existsSync(commonPath)) {
			res.type('text/plain').send(fs.readFileSync(commonPath, 'utf-8'));
			return;
		}
		res.status(404).json({ error: `File not found: ${relativePath}` });
		return;
	}

	res.type('text/plain').send(fs.readFileSync(filePath, 'utf-8'));
});

app.get('/api/mod/:modId/files/:dir', (req, res) => {
	const dirPath = path.join(REPO_ROOT, 'mods', req.params.modId, req.params.dir);
	if (!fs.existsSync(dirPath)) {
		res.json({ files: [] });
		return;
	}
	const files = fs.readdirSync(dirPath, { recursive: true })
		.filter(f => typeof f === 'string')
		.sort();
	res.json({ files });
});

// Serve palette files - check content dir, maps, bits
app.get('/api/palette/:modId/*', (req, res) => {
	const palPath = (req.params as unknown as Record<string, string>)[0];
	const modId = req.params.modId;

	// Search on disk first
	const searchPaths = [
		path.join(REPO_ROOT, 'mods', modId, palPath),
		path.join(REPO_ROOT, 'mods', modId, 'bits', palPath),
		path.join(getContentDir(modId), palPath),
	];

	const mapsDir = path.join(REPO_ROOT, 'mods', modId, 'maps');
	if (fs.existsSync(mapsDir)) {
		for (const mapDir of fs.readdirSync(mapsDir)) {
			searchPaths.push(path.join(mapsDir, mapDir, palPath));
		}
	}

	for (const p of searchPaths) {
		if (fs.existsSync(p)) {
			res.type('application/octet-stream').send(fs.readFileSync(p));
			return;
		}
	}

	// Try extracting from MIX archives (reverse order - later overrides earlier)
	const archives = getMixArchives(modId);
	for (let i = archives.length - 1; i >= 0; i--) {
		const data = archives[i].extract(palPath);
		if (data) {
			res.type('application/octet-stream').send(data);
			return;
		}
	}

	res.status(404).json({ error: `Palette not found: ${palPath}` });
});

app.get('/api/palettes/:modId', (req, res) => {
	const palettes: string[] = [];
	const modId = req.params.modId;

	// Check content dir for .pal files
	const contentDir = getContentDir(modId);
	if (fs.existsSync(contentDir)) {
		for (const file of fs.readdirSync(contentDir)) {
			if (file.endsWith('.pal')) {
				palettes.push(file);
			}
		}
	}

	// Check maps for .pal files
	const mapsDir = path.join(REPO_ROOT, 'mods', modId, 'maps');
	if (fs.existsSync(mapsDir)) {
		for (const mapDir of fs.readdirSync(mapsDir)) {
			const mapPath = path.join(mapsDir, mapDir);
			if (fs.statSync(mapPath).isDirectory()) {
				for (const file of fs.readdirSync(mapPath)) {
					if (file.endsWith('.pal')) {
						palettes.push(`maps/${mapDir}/${file}`);
					}
				}
			}
		}
	}

	res.json({ palettes, contentDir });
});

// Serve sprite files - check bits/, then MIX archives
app.get('/api/mod/:modId/sprite/*', (req, res) => {
	const spritePath = (req.params as unknown as Record<string, string>)[0];
	const modId = req.params.modId;

	// Check bits/ directory first
	const filePath = path.join(REPO_ROOT, 'mods', modId, 'bits', spritePath);
	if (fs.existsSync(filePath)) {
		res.type('application/octet-stream').send(fs.readFileSync(filePath));
		return;
	}

	// Search MIX archives in reverse order (later archives override earlier ones,
	// matching engine behavior where hires.mix overrides conquer.mix)
	const archives = getMixArchives(modId);
	for (let i = archives.length - 1; i >= 0; i--) {
		const data = archives[i].extract(spritePath);
		if (data) {
			console.log(`  ${spritePath}: found in ${archives[i].archiveName} (${data.length} bytes)`);
			res.type('application/octet-stream').send(data);
			return;
		}
	}

	res.status(404).json({ error: `Sprite not found: ${spritePath}` });
});

// Save sprite file to bits/ directory
app.put('/api/mod/:modId/sprite/*', express.raw({ type: 'application/octet-stream', limit: '2mb' }), (req, res) => {
	const spritePath = (req.params as unknown as Record<string, string>)[0];
	const modId = req.params.modId;

	// Validate: only allow saving to bits/ within the mod directory
	const bitsDir = path.join(REPO_ROOT, 'mods', modId, 'bits');
	const filePath = path.join(bitsDir, spritePath);
	const resolved = path.resolve(filePath);
	if (!resolved.startsWith(path.resolve(bitsDir))) {
		res.status(403).json({ error: 'Path traversal not allowed' });
		return;
	}

	// Create bits/ directory if needed
	const fileDir = path.dirname(filePath);
	if (!fs.existsSync(fileDir)) {
		fs.mkdirSync(fileDir, { recursive: true });
	}

	const data = req.body as Buffer;
	fs.writeFileSync(filePath, data);
	const relPath = `mods/${modId}/bits/${spritePath}`;
	console.log(`Saved sprite: ${relPath} (${data.length} bytes)`);
	res.json({ ok: true, path: relPath, bytes: data.length });
});

// Open the mods/ directory in file manager
app.post('/api/open-mods-dir', (_req, res) => {
	const modsDir = path.join(REPO_ROOT, 'mods');
	const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
	exec(`${cmd} "${modsDir}"`, (err) => {
		if (err) res.status(500).json({ error: err.message });
		else res.json({ ok: true });
	});
});

// Copy a mod to a new directory
app.post('/api/mod/:modId/copy', (req, res) => {
	const srcDir = path.join(REPO_ROOT, 'mods', req.params.modId);
	const newName = req.body?.newName;
	if (!newName || typeof newName !== 'string') {
		res.status(400).json({ error: 'newName is required' });
		return;
	}
	// Sanitize name
	const safeName = newName.replace(/[^a-zA-Z0-9_-]/g, '');
	if (!safeName) {
		res.status(400).json({ error: 'Invalid mod name' });
		return;
	}
	const destDir = path.join(REPO_ROOT, 'mods', safeName);
	if (fs.existsSync(destDir)) {
		res.status(409).json({ error: `mods/${safeName}/ already exists` });
		return;
	}
	if (!fs.existsSync(srcDir)) {
		res.status(404).json({ error: `Source mod not found` });
		return;
	}
	// Recursive copy
	fs.cpSync(srcDir, destDir, { recursive: true });
	res.json({ ok: true, path: `mods/${safeName}` });
});

app.listen(PORT, () => {
	console.log(`OpenRA Mod Studio server running on http://localhost:${PORT}`);
	console.log(`Repo root: ${REPO_ROOT}`);
	console.log(`Content dir (ra): ${getContentDir('ra')}`);
});
