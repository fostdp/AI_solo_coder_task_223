const fs = require('fs');
const path = require('path');
const {
  TEST_DATA_DIR,
  getTestDataPath,
  createMockFileStorage,
  createTestMembers,
  runTest,
  assertEqual,
  assertTrue,
  assertFalse
} = require('./testUtils');

const COUPON_TYPES = [
  { id: 'basic', name: '基础免做券', cost: 5, description: '免除1个基础任务（权重1）' },
  { id: 'standard', name: '标准免做券', cost: 10, description: '免除1个标准任务（权重2）' },
  { id: 'premium', name: '高级免做券', cost: 15, description: '免除1个高级任务（权重3）' },
  { id: 'any', name: '万能免做券', cost: 20, description: '免除任意任务（不限权重）' }
];

function getCouponWeight(typeId) {
  switch(typeId) {
    case 'any': return 999;
    case 'premium': return 3;
    case 'standard': return 2;
    default: return 1;
  }
}

function canRedeemCoupon(memberPoints, couponCost) {
  return memberPoints >= couponCost;
}

function canUseCoupon(coupon, assignmentWeight) {
  if (coupon.status !== 'available') return false;
  if (coupon.typeId === 'any') return true;
  return getCouponWeight(coupon.typeId) >= assignmentWeight;
}

function calculateMemberCouponStats(coupons, memberId) {
  const memberCoupons = coupons.filter(c => c.memberId === memberId);
  return {
    total: memberCoupons.length,
    available: memberCoupons.filter(c => c.status === 'available').length,
    used: memberCoupons.filter(c => c.status === 'used').length,
    expired: memberCoupons.filter(c => c.status === 'expired').length
  };
}

describe('免做券系统测试', () => {
  
  describe('免做券类型配置', () => {
    
    test('应该有4种免做券类型', () => {
      assertEqual(COUPON_TYPES.length, 4);
    });
    
    test('基础免做券成本应该是5积分', () => {
      const basic = COUPON_TYPES.find(t => t.id === 'basic');
      assertEqual(basic.cost, 5);
    });
    
    test('标准免做券成本应该是10积分', () => {
      const standard = COUPON_TYPES.find(t => t.id === 'standard');
      assertEqual(standard.cost, 10);
    });
    
    test('高级免做券成本应该是15积分', () => {
      const premium = COUPON_TYPES.find(t => t.id === 'premium');
      assertEqual(premium.cost, 15);
    });
    
    test('万能免做券成本应该是20积分', () => {
      const any = COUPON_TYPES.find(t => t.id === 'any');
      assertEqual(any.cost, 20);
    });
  });
  
  describe('免做券权重计算', () => {
    
    test('基础免做券权重应该是1', () => {
      assertEqual(getCouponWeight('basic'), 1);
    });
    
    test('标准免做券权重应该是2', () => {
      assertEqual(getCouponWeight('standard'), 2);
    });
    
    test('高级免做券权重应该是3', () => {
      assertEqual(getCouponWeight('premium'), 3);
    });
    
    test('万能免做券权重应该是999', () => {
      assertEqual(getCouponWeight('any'), 999);
    });
  });
  
  describe('兑换逻辑', () => {
    
    test('积分足够时应该可以兑换', () => {
      assertTrue(canRedeemCoupon(10, 5));
      assertTrue(canRedeemCoupon(5, 5));
    });
    
    test('积分不足时应该不能兑换', () => {
      assertFalse(canRedeemCoupon(4, 5));
      assertFalse(canRedeemCoupon(0, 5));
    });
    
    test('5积分应该只能兑换基础免做券', () => {
      assertTrue(canRedeemCoupon(5, 5));
      assertFalse(canRedeemCoupon(5, 10));
      assertFalse(canRedeemCoupon(5, 15));
      assertFalse(canRedeemCoupon(5, 20));
    });
    
    test('20积分应该可以兑换所有类型的免做券', () => {
      assertTrue(canRedeemCoupon(20, 5));
      assertTrue(canRedeemCoupon(20, 10));
      assertTrue(canRedeemCoupon(20, 15));
      assertTrue(canRedeemCoupon(20, 20));
    });
  });
  
  describe('使用逻辑', () => {
    
    test('可用的基础免做券应该能用于权重1的任务', () => {
      const coupon = { typeId: 'basic', status: 'available' };
      assertTrue(canUseCoupon(coupon, 1));
    });
    
    test('可用的基础免做券不应该能用于权重2的任务', () => {
      const coupon = { typeId: 'basic', status: 'available' };
      assertFalse(canUseCoupon(coupon, 2));
    });
    
    test('可用的标准免做券应该能用于权重2的任务', () => {
      const coupon = { typeId: 'standard', status: 'available' };
      assertTrue(canUseCoupon(coupon, 2));
      assertTrue(canUseCoupon(coupon, 1));
    });
    
    test('可用的万能免做券应该能用于任意权重的任务', () => {
      const coupon = { typeId: 'any', status: 'available' };
      assertTrue(canUseCoupon(coupon, 1));
      assertTrue(canUseCoupon(coupon, 2));
      assertTrue(canUseCoupon(coupon, 3));
      assertTrue(canUseCoupon(coupon, 10));
    });
    
    test('已使用的免做券不应该能再使用', () => {
      const coupon = { typeId: 'any', status: 'used' };
      assertFalse(canUseCoupon(coupon, 1));
    });
    
    test('已过期的免做券不应该能再使用', () => {
      const coupon = { typeId: 'any', status: 'expired' };
      assertFalse(canUseCoupon(coupon, 1));
    });
  });
  
  describe('统计逻辑', () => {
    
    test('应该正确统计成员的免做券数量', () => {
      const coupons = [
        { memberId: 1, status: 'available' },
        { memberId: 1, status: 'used' },
        { memberId: 1, status: 'available' },
        { memberId: 2, status: 'available' }
      ];
      
      const stats = calculateMemberCouponStats(coupons, 1);
      assertEqual(stats.total, 3);
      assertEqual(stats.available, 2);
      assertEqual(stats.used, 1);
      assertEqual(stats.expired, 0);
    });
    
    test('应该正确统计已过期的免做券', () => {
      const coupons = [
        { memberId: 1, status: 'available' },
        { memberId: 1, status: 'expired' },
        { memberId: 1, status: 'expired' }
      ];
      
      const stats = calculateMemberCouponStats(coupons, 1);
      assertEqual(stats.total, 3);
      assertEqual(stats.expired, 2);
    });
    
    test('没有免做券的成员统计应该全为0', () => {
      const coupons = [
        { memberId: 1, status: 'available' }
      ];
      
      const stats = calculateMemberCouponStats(coupons, 2);
      assertEqual(stats.total, 0);
      assertEqual(stats.available, 0);
      assertEqual(stats.used, 0);
      assertEqual(stats.expired, 0);
    });
  });
  
  describe('免做券等级对比', () => {
    
    test('基础免做券成本最低', () => {
      const basic = COUPON_TYPES.find(t => t.id === 'basic');
      const standard = COUPON_TYPES.find(t => t.id === 'standard');
      assertTrue(basic.cost < standard.cost);
    });
    
    test('万能免做券成本最高', () => {
      const any = COUPON_TYPES.find(t => t.id === 'any');
      const premium = COUPON_TYPES.find(t => t.id === 'premium');
      assertTrue(any.cost > premium.cost);
    });
    
    test('免做券成本按等级递增', () => {
      const basic = COUPON_TYPES.find(t => t.id === 'basic');
      const standard = COUPON_TYPES.find(t => t.id === 'standard');
      const premium = COUPON_TYPES.find(t => t.id === 'premium');
      const any = COUPON_TYPES.find(t => t.id === 'any');
      
      assertTrue(basic.cost < standard.cost);
      assertTrue(standard.cost < premium.cost);
      assertTrue(premium.cost < any.cost);
    });
  });
});
