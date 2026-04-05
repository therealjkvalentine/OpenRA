import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { exec } from 'child_process';

const app = express();
const PORT = 3001;

// The repo root is two levels up from openra-mod-studio/server/
const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');

app.use(cors());
app.use(express.json());

app.get('/api/health', (_req, res) => {
	res.json({ ok: true, repoRoot: REPO_ROOT });
});

// Serve mod manifest
app.get('/api/mod/:modId/manifest', (req, res) => {
	const filePath = path.join(REPO_ROOT, 'mods', req.params.modId, 'mod.yaml');
	if (!fs.existsSync(filePath)) {
		res.status(404).json({ error: `Mod '${req.params.modId}' not found` });
		return;
	}
	res.type('text/plain').send(fs.readFileSync(filePath, 'utf-8'));
});

// Serve any file under a mod directory
app.get('/api/mod/:modId/file/*', (req, res) => {
	const relativePath = (req.params as unknown as Record<string, string>)[0];
	const filePath = path.join(REPO_ROOT, 'mods', req.params.modId, relativePath);

	// Prevent path traversal
	const resolved = path.resolve(filePath);
	const modDir = path.resolve(REPO_ROOT, 'mods', req.params.modId);
	if (!resolved.startsWith(modDir)) {
		res.status(403).json({ error: 'Path traversal not allowed' });
		return;
	}

	if (!fs.existsSync(filePath)) {
		// Try in common mod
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

// List files in a mod directory (e.g., bits/)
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

// Serve palette files (binary)
app.get('/api/palette/:modId/*', (req, res) => {
	const palPath = (req.params as unknown as Record<string, string>)[0];
	// Search in mod maps and bits directories for .pal files
	const searchPaths = [
		path.join(REPO_ROOT, 'mods', req.params.modId, palPath),
		path.join(REPO_ROOT, 'mods', req.params.modId, 'bits', palPath),
	];

	// Also search recursively in maps for palette files
	const mapsDir = path.join(REPO_ROOT, 'mods', req.params.modId, 'maps');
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

	res.status(404).json({ error: `Palette not found: ${palPath}` });
});

// List available palettes
app.get('/api/palettes/:modId', (req, res) => {
	const palettes: string[] = [];
	const mapsDir = path.join(REPO_ROOT, 'mods', req.params.modId, 'maps');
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
	res.json({ palettes });
});

// Serve raw sprite file from bits/ directory
app.get('/api/mod/:modId/sprite/*', (req, res) => {
	const spritePath = (req.params as unknown as Record<string, string>)[0];
	const filePath = path.join(REPO_ROOT, 'mods', req.params.modId, 'bits', spritePath);
	if (fs.existsSync(filePath)) {
		res.type('application/octet-stream').send(fs.readFileSync(filePath));
		return;
	}
	res.status(404).json({ error: `Sprite not found: ${spritePath}` });
});

// Open a mod folder in the system file manager
app.post('/api/mod/:modId/open', (req, res) => {
	const modDir = path.join(REPO_ROOT, 'mods', req.params.modId);
	if (!fs.existsSync(modDir)) {
		res.status(404).json({ error: 'Mod directory not found' });
		return;
	}
	const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
	exec(`${cmd} "${modDir}"`, (err) => {
		if (err) res.status(500).json({ error: err.message });
		else res.json({ ok: true });
	});
});

app.listen(PORT, () => {
	console.log(`OpenRA Mod Studio server running on http://localhost:${PORT}`);
	console.log(`Repo root: ${REPO_ROOT}`);
});
