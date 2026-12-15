'use strict';
const fs = require('node:fs');
const path = require('node:path');

const markers = {
  'package.json': 'JavaScript', 'tsconfig.json': 'TypeScript', 'pyproject.toml': 'Python',
  'requirements.txt': 'Python', 'Cargo.toml': 'Rust', 'go.mod': 'Go', 'CMakeLists.txt': 'C/C++',
  'pom.xml': 'Java', 'build.gradle': 'JVM', 'app.asar': 'Electron',
};
const extensions = {
  '.c': 'C', '.cpp': 'C++', '.h': 'C/C++', '.cs': 'C#', '.csproj': '.NET', '.sln': '.NET',
  '.dll': 'Windows binary', '.exe': 'Windows binary', '.so': 'Shared library', '.dylib': 'Shared library',
  '.js': 'JavaScript', '.ts': 'TypeScript', '.rs': 'Rust', '.py': 'Python', '.java': 'Java',
  '.hlsl': 'Shader', '.glsl': 'Shader', '.spv': 'Shader', '.comp': 'Shader',
};

function location(root, id) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(id || '') ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(id)) throw Error('Invalid project identifier');
  return path.join(root, 'projects', id);
}

function identify(directory, tools) {
  if (!fs.statSync(directory).isDirectory()) throw Error('Project target must be a directory');
  const technologies = new Set();
  let scanned = 0;
  const entries = fs.opendirSync(directory);
  try {
    for (let entry = entries.readSync(); entry && scanned < 512; entry = entries.readSync()) {
      scanned++;
      if (!entry.isFile()) continue;
      const marker = Object.hasOwn(markers, entry.name) ? markers[entry.name] : undefined;
      const type = marker ?? extensions[path.extname(entry.name).toLowerCase()];
      if (type) technologies.add(type);
    }
  } finally { entries.closeSync(); }
  const types = [...technologies].sort();
  const candidates = new Set();
  if (types.some(type => /binary|library|\.NET|C\+\+/.test(type))) ['rea','ghidra','x64dbg'].forEach(id => candidates.add(id));
  if (types.some(type => /JavaScript|TypeScript|Electron/.test(type))) candidates.add('rea');
  if (types.includes('Shader')) ['rga','renderdoc'].forEach(id => candidates.add(id));
  if (types.includes('Python')) candidates.add('python');
  return {technologies: types, entriesInspected: scanned,
    tools: [...candidates].map(id => ({id, available: Boolean(tools[id])}))};
}

function register(root, id, target, tools) {
  const project = location(root, id);
  const directory = fs.realpathSync(target);
  const inventory = identify(directory, tools);
  const projects = path.dirname(project);
  fs.mkdirSync(projects, {recursive: true});
  if (!fs.lstatSync(projects).isDirectory()) throw Error('Invalid project registry');
  if (fs.existsSync(project)) throw Error('projeto já existe');
  fs.mkdirSync(project);
  fs.mkdirSync(path.join(project, 'memory'));
  fs.writeFileSync(path.join(project, 'registration.json'), JSON.stringify({id, directory}, null, 2) + '\n', {flag: 'wx'});
  return {project: id, ...inventory};
}

function inspect(root, id, tools) {
  const project = location(root, id);
  if (!fs.lstatSync(path.dirname(project)).isDirectory() || !fs.lstatSync(project).isDirectory()) {
    throw Error('Invalid project registry');
  }
  const {directory} = JSON.parse(fs.readFileSync(path.join(project, 'registration.json'), 'utf8'));
  return {project: id, ...identify(directory, tools)};
}

module.exports = {register, inspect};
