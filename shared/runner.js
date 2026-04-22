/**
 * shared/runner.js
 * Visually informative test runner with live output and rich summary.
 */

class Runner {
  constructor(name) {
    this.name   = name;
    this.passed = 0;
    this.failed = 0;
    this.items  = [];
  }

  assert(name, condition, detail = '') {
    if (condition) {
      this.passed++;
      this.items.push({ ok: true, name });
      console.log(`  \x1b[32m✔\x1b[0m  ${name}`);
    } else {
      this.failed++;
      this.items.push({ ok: false, name, detail });
      console.log(`  \x1b[31m✘\x1b[0m  ${name}`);
      if (detail) console.log(`       \x1b[90m→ ${String(detail).slice(0, 280)}\x1b[0m`);
    }
  }

  summary() {
    const total    = this.passed + this.failed;
    const passRate = total > 0 ? Math.round((this.passed / total) * 100) : 0;
    const filled   = Math.round((this.passed / (total || 1)) * 20);
    const bar      = '\x1b[32m' + '█'.repeat(filled) + '\x1b[90m' + '░'.repeat(20 - filled) + '\x1b[0m';

    console.log('\n\x1b[90m' + '═'.repeat(58) + '\x1b[0m');
    console.log(`\x1b[1m  ${this.name} — Results\x1b[0m`);
    console.log('\x1b[90m' + '═'.repeat(58) + '\x1b[0m');
    console.log(`  Total     : ${total}`);
    console.log(`  \x1b[32mPassed\x1b[0m    : ${this.passed}  ${bar}`);
    console.log(`  \x1b[31mFailed\x1b[0m    : ${this.failed}`);
    console.log(`  Pass rate : ${passRate}%`);

    if (this.failed > 0) {
      console.log('\n  \x1b[31mFailed tests:\x1b[0m');
      this.items
        .filter(i => !i.ok)
        .forEach(i => {
          console.log(`    \x1b[31m✘\x1b[0m  ${i.name}`);
          if (i.detail) console.log(`       \x1b[90m→ ${String(i.detail).slice(0, 200)}\x1b[0m`);
        });
    }

    console.log('\x1b[90m' + '═'.repeat(58) + '\x1b[0m\n');
    return this.failed;
  }

  exit() {
    const failed = this.summary();
    process.exit(failed > 0 ? 1 : 0);
  }
}

module.exports = Runner;