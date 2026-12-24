'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { test } = require('node:test');

const html = fs.readFileSync('index.html', 'utf8');
const extract = (start, end) => html.slice(html.indexOf(start), html.indexOf(end));

function setup() {
  const elements = {}, notices = [];
  let stored = '', fail = false;
  const element = id => elements[id] ||= {
    value:'', innerHTML:'', textContent:'', classList:{ toggle() {} }
  };
  element('planPriority').value = 'normal';
  const context = vm.createContext({
    DB:{ planningProjects:[] }, KEY:'test',
    localStorage:{ setItem(_key, value) { if (fail) throw new Error('full'); stored = value; } },
    $:element, toast:message => notices.push(message), confirm:() => true,
    clone:value => JSON.parse(JSON.stringify(value)),
    esc:value => String(value ?? '').replace(/[&<>"']/g, char =>
      ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char])
  });
  vm.runInContext(
    'let activePlanningProjectId=null;\n' +
    extract('function validPlanningDate(', 'function loadDB()') +
    extract('function planningMoney(', 'function appendRadioLog(') +
    '\nglobalThis.handlers = { createPlanningProject, selectPlanningProject, deletePlanningProject, savePlanningBudget, clearPlanningBudget, addPlanningExpense, deletePlanningExpense, addPlanningTask, togglePlanningTask, deletePlanningTask, sanitizePlanningProjects };',
    context
  );
  return { ...context.handlers, context, element, notices, getStored:() => stored, setFail:value => { fail = value; } };
}

test('projects calculate estimates precisely and track tasks without rendering HTML input', () => {
  const app = setup();
  app.element('planName').value = 'Obras <teste>';
  app.createPlanningProject();
  app.element('planBudget').value = '100,00';
  app.savePlanningBudget();
  app.element('planExpense').value = 'Materiais';
  app.element('planExpenseValue').value = '25,50';
  app.addPlanningExpense();
  app.element('planExpense').value = '<img src=x>';
  app.element('planExpenseValue').value = '100,15';
  app.addPlanningExpense();
  assert.match(app.element('planningSummary').textContent, /25,65.*acima do limite/);
  assert.match(app.element('planningExpenses').innerHTML, /&lt;img src=x&gt;/);
  app.element('planTask').value = 'Revisar orçamento';
  app.element('planDeadline').value = '2026-12-30';
  app.element('planPriority').value = 'alta';
  app.addPlanningTask();
  app.togglePlanningTask(0);
  assert.equal(app.context.DB.planningProjects[0].tasks[0].done, true);
  assert.match(app.element('planningSummary').textContent, /1\/1/);
  assert.equal(JSON.parse(app.getStored()).planningProjects[0].expenses[0].cents, 2550);
});

test('invalid amounts and failed storage do not modify or falsely save a project', () => {
  const app = setup();
  app.element('planName').value = 'Projeto';
  app.createPlanningProject();
  app.element('planExpense').value = 'Item';
  app.element('planExpenseValue').value = '12,345';
  app.addPlanningExpense();
  assert.equal(app.context.DB.planningProjects[0].expenses.length, 0);
  app.element('planExpenseValue').value = '12,34';
  app.setFail(true);
  app.addPlanningExpense();
  assert.equal(app.context.DB.planningProjects[0].expenses.length, 0);
  assert.equal(app.element('planExpense').value, 'Item');
  assert.match(app.notices.at(-1), /Não foi possível salvar/);
});

test('projects remain separate and invalid imported entries are discarded', () => {
  const app = setup();
  app.element('planName').value = 'Primeiro';
  app.createPlanningProject();
  app.element('planTask').value = 'Tarefa A';
  app.addPlanningTask();
  app.element('planName').value = 'Segundo';
  app.createPlanningProject();
  assert.equal(app.context.DB.planningProjects[1].tasks.length, 0);
  app.selectPlanningProject('1');
  assert.match(app.element('planningTasks').innerHTML, /Tarefa A/);
  const cleaned = app.sanitizePlanningProjects([
    { id:1, name:'Projeto', budget:0, tasks:[
      { name:'inválida', deadline:'2026-02-30', priority:'alta', done:false },
      { name:'válida', deadline:'', priority:'normal', done:false }
    ], expenses:[{ name:'inválida', cents:-1 }] },
    { id:1, name:'Duplicado', budget:0 }
  ]);
  assert.equal(cleaned.length, 1);
  assert.equal(cleaned[0].tasks.length, 1);
  assert.equal(cleaned[0].expenses.length, 0);
});
