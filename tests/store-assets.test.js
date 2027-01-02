'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');

test('site and Android packages include every icon referenced by the web manifest', () => {
  const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
  const workflow = fs.readFileSync('.github/workflows/main.yml', 'utf8');
  const siteStep = workflow.slice(workflow.indexOf('- name: Preparar ficheiros'), workflow.indexOf('- name: Preparar ambiente isolado de testes'));
  const androidStep = workflow.slice(workflow.indexOf('- name: Compilar APK'), workflow.indexOf('- name: Assinar APK e pacote Android'));
  for (const step of [siteStep, androidStep]) {
    const files = step.match(/for f in ([^\n]+); do/)?.[1].split(/\s+/);
    assert.ok(files, 'asset copy list not found');
    for (const icon of manifest.icons) {
      const path = icon.src.replace(/^\.\//, '');
      assert.ok(fs.existsSync(path), `${path} does not exist`);
      assert.ok(files.includes(path), `${path} is missing from the package`);
    }
  }
});
