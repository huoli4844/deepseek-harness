/** 设备台容器：工厂、设备与排程选择编排；只读原型，不写设备状态或执行改派。 */
(function(){
  'use strict';
  var data=window.HangyuOperating,source=data.equipmentDesk,panel=document.querySelector('[data-brain-panel="equipment"]');
  if(!source||!panel)return;
  var state={factoryId:'hefei',selectedId:'EQ-HF-01',filter:'all',range:'week',taskId:null,signalView:'history'};
  panel.className='brain-view executive-view equipment-desk';
  function render(){var vm=source.select(state.factoryId,state.selectedId,state.filter,state.range,state.taskId);if(!vm)return;
    state.selectedId=vm.selected?vm.selected.id:null;state.taskId=vm.task?vm.task.id:null;
    window.dispatchEvent(new CustomEvent('hangyu-equipment-before-render'));panel.dataset.factoryId=state.factoryId;
    panel.innerHTML=window.HangyuEquipmentView(vm,state);window.dispatchEvent(new CustomEvent('hangyu-equipment-render'));
  }
  function selectTask(id){var item=source.tasks.find(function(task){return task.id===id;});if(!item)return;state.selectedId=item.equipmentId;state.taskId=id;render();}
  /** 鼠标与键盘预览共用卡片，只更新矩阵信息，不重建图表。 */
  function preview(event){var button=event.target.closest('[data-ed-machine]');if(!button||button.disabled)return;var item=source.select(state.factoryId,button.dataset.edMachine,state.filter,state.range).selected;panel.querySelector('.ed-matrix-preview').innerHTML=window.HangyuEquipmentPreview(item);}
  panel.addEventListener('pointerover',preview);
  panel.addEventListener('focusin',preview);
  panel.addEventListener('pointerout',function(event){if(!event.target.closest('[data-ed-machine]')||event.relatedTarget&&event.relatedTarget.closest('[data-ed-machine]'))return;var vm=source.select(state.factoryId,state.selectedId,state.filter,state.range);panel.querySelector('.ed-matrix-preview').innerHTML=window.HangyuEquipmentPreview(vm.selected);});
  panel.addEventListener('click',function(event){var button=event.target.closest('button');if(!button)return;
    if(button.dataset.edPlant){state.factoryId=button.dataset.edPlant;state.selectedId=null;state.taskId=null;state.filter='all';render();}
    if(button.dataset.edMachine){state.selectedId=button.dataset.edMachine;state.taskId=null;render();}
    if(button.dataset.edFilter){state.filter=button.dataset.edFilter;state.taskId=null;render();}
    if(button.dataset.edRange){state.range=button.dataset.edRange;state.taskId=null;render();}
    if(button.dataset.edTask)selectTask(button.dataset.edTask);
    if(button.dataset.edSignal){state.signalView=button.dataset.edSignal;render();}
    if(button.dataset.edAction){var kind=button.dataset.edAction,id=button.dataset.edId;
      if(kind==='order')window.HangyuOperatingUI.openOrder(id);
      if(kind==='factory')window.HangyuOperatingUI.openFactory(id);
      if(kind==='person')window.HangyuOperatingUI.navigate('people',{personId:id});
      if(kind==='equipment'){state.selectedId=id;state.taskId=null;state.filter='all';render();}
    }
  });
  window.addEventListener('hangyu-operating-navigate',function(event){if(event.detail.view!=='equipment')return;var context=event.detail.context||{};
    var item=source.machines.find(function(machine){return machine.id===context.equipmentId;});
    if(item){state.factoryId=item.factoryId;state.selectedId=item.id;state.filter='all';state.taskId=null;}
    else if(context.factoryId){state.factoryId=context.factoryId;state.selectedId=null;state.filter='all';state.taskId=null;}
    render();
  });
  window.addEventListener('hangyu-equipment-chart-select',function(event){var vm=source.select(state.factoryId,state.selectedId,state.filter,state.range,state.taskId),task=vm.tasks[event.detail.index];if(task)selectTask(task.id);});
  render();
})();
