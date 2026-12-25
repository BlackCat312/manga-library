const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'data.json');
const data = JSON.parse(fs.readFileSync(file, 'utf8'));

const errors = [];
const requiredFields = [
  'id',
  'title',
  'subject',
  'priority',
  'estimatedHours',
  'completed',
];

if (!Array.isArray(data)) {
  errors.push('data.json должен быть массивом записей');
}

if (Array.isArray(data)) {
  if (data.length < 12) {
    errors.push(`нужно не менее 12 записей, сейчас ${data.length}`);
  }

  const ids = new Set();
  for (const [index, item] of data.entries()) {
    const prefix = `запись ${index + 1}`;

    for (const field of requiredFields) {
      if (!(field in item)) {
        errors.push(`${prefix}: нет поля ${field}`);
      }
    }

    if (!Number.isInteger(item.id) || item.id <= 0) {
      errors.push(`${prefix}: id должен быть положительным целым`);
    } else if (ids.has(item.id)) {
      errors.push(`${prefix}: id ${item.id} повторяется`);
    } else {
      ids.add(item.id);
    }

    if (
      typeof item.title !== 'string' ||
      !item.title.trim() ||
      item.title.trim().length > 100
    ) {
      errors.push(`${prefix}: title должен быть непустой строкой до 100 символов`);
    }

    if (typeof item.subject !== 'string' || !item.subject.trim()) {
      errors.push(`${prefix}: subject должен быть непустой строкой`);
    }

    if (!Number.isInteger(item.priority) || item.priority < 1 || item.priority > 3) {
      errors.push(`${prefix}: priority должен быть целым от 1 до 3`);
    }

    if (
      typeof item.estimatedHours !== 'number' ||
      !Number.isFinite(item.estimatedHours) ||
      item.estimatedHours <= 0
    ) {
      errors.push(`${prefix}: estimatedHours должен быть числом больше 0`);
    }

    if (typeof item.completed !== 'boolean') {
      errors.push(`${prefix}: completed должен быть логическим значением`);
    }
  }

  const subjects = new Set(data.map((item) => item.subject));
  const completedCount = data.filter((item) => item.completed === true).length;
  const plannedCount = data.filter((item) => item.completed === false).length;

  if (subjects.size < 3) {
    errors.push(`нужно минимум 3 категории subject, сейчас ${subjects.size}`);
  }
  if (completedCount === 0 || plannedCount === 0) {
    errors.push('нужны оба значения completed: true и false');
  }

  console.log(`Записей: ${data.length}`);
  console.log(`Категорий subject: ${subjects.size}`);
  console.log(`Прочитано: ${completedCount}`);
  console.log(`В планах: ${plannedCount}`);
}

if (errors.length) {
  console.error('\nОшибки data.json:');
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log('data.json соответствует требованиям этапа 1.');
