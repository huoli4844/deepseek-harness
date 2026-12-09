/** 经营动态仿真事件源；均为拟定的预计事项，不写入合同、设备或财务台账。 */
(function(){
  'use strict';
  var events=[];
  var plants=[
    ['hefei','合肥','精密支承组件年度框架合同','12-09 14:30','MC-017 五轴加工中心','12-12 12:00—13:00','核对六安热处理交接承诺'],
    ['tianjin','天津','检测配套服务合同','12-10 10:00','终检检测设备','12-11 12:00—13:00','确认发往合肥的检测资料清单'],
    ['nanchang','南昌','成形件批次采购合同','12-11 15:00','成形辅助设备','12-10 12:00—13:00','确认补料到货与质量检验窗口'],
    ['luan','六安','热处理加工服务合同','12-10 16:00','HT-03 备用热处理炉','12-11 12:00—13:00','组织 HT-02 校准试炉验收复核']
  ];
  plants.forEach(function(p){
    events.push({id:p[0]+'-contract',plants:[p[0]],channel:'business',tag:'合同预计',title:p[1]+'：预计 '+p[3]+' 签订新合同',body:p[2]+'；条款仍在复核，尚未签订，未计入收入预测。',action:'销售与法务确认签约条件，签订后再核对产能承诺。',owner:p[1]+'经营负责人 / 法务',due:p[3],status:'预计签约',source:'CRM / 合同协同'});
    events.push({id:p[0]+'-maintenance',plants:[p[0]],channel:'business',tag:'日常检修',title:p[1]+'：'+p[4]+'计划检修 1 小时',body:'拟定窗口 '+p[5]+'；属于日常保养，不代表新增故障或已停机。',action:'设备部核对班次与工单窗口，复核后执行，不自动改派。',owner:p[1]+'设备部 / 计划部',due:p[5],status:'计划待复核',source:'EAM / 维保计划'});
    events.push({id:p[0]+'-personal',plants:[p[0]],channel:'personal',audience:'factory',tag:'待我协调',title:p[6],body:'当前角色：'+p[1]+'厂长；需协调责任部门确认保障条件与交接时间。',action:'收齐责任人回执，明确恢复条件，再复核当班计划。',owner:p[1]+'生产 / 质量 / 计划负责人',due:'12-08 09:30',status:'待协调',source:'OA / 协同待办'});
    events.push({id:p[0]+'-review',plants:[p[0]],channel:'personal',audience:'factory',tag:'待我复核',title:p[1]+'：复核次日资源保障清单',body:'重点核对齐套、设备窗口、岗位到岗与质量放行；缺项须保留责任和恢复时间。',action:'检查保障清单，确认跨部门衔接；审批前需核对保障条件。',owner:p[1]+'计划负责人',due:'12-07 17:00',status:'待复核',source:'MES / 保障清单'});
    events.push({id:p[0]+'-ceo',plants:[p[0]],channel:'personal',audience:'overview',tag:'待我关注',title:'跟进'+p[1]+'新合同与产能承诺',body:p[2]+'预计 '+p[3]+' 签订；待经营负责人提供条款和履约能力复核意见。',action:'听取经营负责人汇报，关注交期、毛利与履约条件，尚未形成签约决定。',owner:p[1]+'经营负责人 / CEO',due:p[3],status:'待方案汇报',source:'经营协同 / 待办'});
  });
  events.push({id:'handoff',plants:['luan','hefei'],channel:'business',tag:'跨厂交接',title:'六安 → 合肥：热处理交接等待恢复承诺',body:'HY-025 后序加工窗口依赖试炉验收及质量放行；当前仍未满足开工条件。',action:'六安反馈试炉验收结果，合肥复核接收窗口；HT-03 替代尚待人工确认。',owner:'六安生产负责人 / 合肥计划负责人',due:'12-08 10:00',status:'待恢复承诺',source:'MES / 跨厂交接'});
  events.push({id:'material-arrival',plants:['nanchang'],channel:'business',tag:'物料到货',title:'南昌：补料拟于 12-08 08:30 到厂',body:'供应链正在核对供应商承诺；到厂后仍需检验，当前缺料状态未解除。',action:'确认运输回执与检验窗口，验收齐套后再复核开工计划。',owner:'南昌供应链 / 质量部',due:'12-08 08:30',status:'预计待确认',source:'SRM / 到货协同'});
  events.push({id:'quality-release',plants:['tianjin','hefei'],channel:'business',tag:'质量复核',title:'天津：检测配套资料待牵头厂确认',body:'HY-025 检测结果与追溯批号拟于 12-10 14:00 交接；资料接收仍未确认。',action:'核对批号与检验记录完整性，取得合肥接收回执。',owner:'天津质量负责人 / 合肥计划负责人',due:'12-10 14:00',status:'待接收确认',source:'QMS / 资料交接'});
  window.HangyuAttentionData={events:events,interval:6000};
})();
