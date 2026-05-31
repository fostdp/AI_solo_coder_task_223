const fs = require('fs');
const path = require('path');

const allResults = [];
let currentDescribe = null;

global.describe = function(name, fn) {
  console.log(`\n📁 ${name}`);
  currentDescribe = name;
  fn();
  currentDescribe = null;
};

global.test = function(name, fn) {
  try {
    fn();
    console.log(`  ✅ ${name}`);
    allResults.push({ success: true, describe: currentDescribe, name });
  } catch (error) {
    console.log(`  ❌ ${name}`);
    console.log(`     错误: ${error.message}`);
    if (error.expected !== undefined) {
      console.log(`     期望: ${error.expected}`);
      console.log(`     实际: ${error.actual}`);
    }
    allResults.push({ success: false, describe: currentDescribe, name, error: error.message });
  }
};

global.it = global.test;

function assertEqual(actual, expected, message) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    const err = new Error(message || `Assertion failed`);
    err.expected = JSON.stringify(expected);
    err.actual = JSON.stringify(actual);
    throw err;
  }
}

function assertTrue(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed: expected true');
  }
}

function assertFalse(condition, message) {
  if (condition) {
    throw new Error(message || 'Assertion failed: expected false');
  }
}

function assertThrows(fn, message) {
  let threw = false;
  try {
    fn();
  } catch (e) {
    threw = true;
  }
  if (!threw) {
    throw new Error(message || 'Assertion failed: expected function to throw');
  }
}

global.assertEqual = assertEqual;
global.assertTrue = assertTrue;
global.assertFalse = assertFalse;
global.assertThrows = assertThrows;

console.log('\n╔══════════════════════════════════════════════════╗');
console.log('║           合租屋清洁排班系统 - 单元测试           ║');
console.log('╚══════════════════════════════════════════════════╝');

const testFiles = [
  path.join(__dirname, 'scheduleAlgorithm.test.js'),
  path.join(__dirname, 'reminder.test.js'),
  path.join(__dirname, 'checkinTime.test.js'),
  path.join(__dirname, 'coupons.test.js'),
  path.join(__dirname, 'statistics.test.js'),
  path.join(__dirname, 'landlord.test.js')
];

testFiles.forEach(file => {
  if (fs.existsSync(file)) {
    try {
      delete require.cache[require.resolve(file)];
      require(file);
    } catch (error) {
      console.error(`\n❌ 测试文件加载失败: ${path.basename(file)}`);
      console.error(`   错误: ${error.message}`);
      allResults.push({ 
        success: false, 
        describe: '文件加载', 
        name: path.basename(file), 
        error: error.message 
      });
    }
  }
});

const passed = allResults.filter(r => r.success).length;
const failed = allResults.filter(r => !r.success).length;

console.log('\n╔══════════════════════════════════════════════════╗');
console.log('║                    测试结果汇总                    ║');
console.log('╠══════════════════════════════════════════════════╣');
console.log(`║  总计: ${allResults.length} 个测试`);
console.log(`║  ✅ 通过: ${passed}`);
console.log(`║  ❌ 失败: ${failed}`);
console.log('╚══════════════════════════════════════════════════╝\n');

if (failed > 0) {
  console.log('\n失败的测试:');
  allResults.filter(r => !r.success).forEach(r => {
    console.log(`  ❌ [${r.describe}] ${r.name}`);
    if (r.error) console.log(`     ${r.error}`);
  });
  console.log('');
  process.exit(1);
} else {
  console.log('\n🎉 所有测试通过！\n');
  process.exit(0);
}
