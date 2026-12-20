/** 航宇智造演示前端运行时英文翻译：根据 lang=en 将 DOM、Canvas 与对话框文本切换为英文。 */
(function () {
  'use strict'
  var params = new URLSearchParams(window.location.search)
  var requested = (params.get('lang') || params.get('locale') || '').toLowerCase()
  var language = requested.indexOf('en') === 0 ? 'en' : 'zh'
  if (language !== 'en') {
    document.documentElement.lang = 'zh-CN'
    return
  }
  document.documentElement.lang = 'en'
  var dict = window.__BRAIN_EN__ || {}
  var cache = new Map()
  var HAN = /[\u4e00-\u9fff]/
  var RUN = /[\u4e00-\u9fff]+/g
  var ATTRS = ['title', 'placeholder', 'aria-label', 'aria-description', 'alt', 'value']
  var lastText = new WeakMap()

  function has(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key)
  }

  function tidy(value) {
    return value
      .replace(/\u3000/g, ' ')
      .replace(/：/g, ': ')
      .replace(/，/g, ', ')
      .replace(/。/g, '. ')
      .replace(/；/g, '; ')
      .replace(/！/g, '! ')
      .replace(/？/g, '? ')
      .replace(/、/g, ', ')
      .replace(/（/g, ' (')
      .replace(/）/g, ') ')
      .replace(/【/g, ' [')
      .replace(/】/g, '] ')
      .replace(/《/g, ' "')
      .replace(/》/g, '" ')
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/[ \t]+,/g, ',')
      .replace(/[ \t]+\./g, '.')
      .replace(/[ \t]+;/g, ';')
      .replace(/[ \t]+:/g, ':')
      .replace(/[ \t]+\)/g, ')')
      .replace(/\([ \t]+/g, '(')
      .replace(/[ \t]{2,}/g, ' ')
  }

  function translateString(value) {
    if (typeof value !== 'string' || value.length === 0 || !HAN.test(value)) return value
    var cached = cache.get(value)
    if (cached !== undefined) return cached
    var result
    if (has(dict, value)) {
      result = dict[value]
    } else {
      result = tidy(value.replace(RUN, function (part) {
        return has(dict, part) ? dict[part] : part
      }))
    }
    cache.set(value, result)
    return result
  }

  function translateTextNode(node) {
    var value = node.nodeValue
    if (typeof value !== 'string' || value.length === 0 || !HAN.test(value)) return
    if (lastText.get(node) === value) return
    var next = translateString(value)
    if (next === value) return
    lastText.set(node, next)
    node.nodeValue = next
  }

  function shouldTranslateAttr(element, name) {
    if (name !== 'value') return true
    return element.tagName === 'INPUT' && /^(?:button|submit|reset)$/i.test(String(element.type || ''))
  }

  function translateAttribute(element, name) {
    if (name !== null && ATTRS.indexOf(name) === -1) return
    var names = name === null ? ATTRS : [name]
    for (var i = 0; i < names.length; i++) {
      var attr = names[i]
      if (!element.hasAttribute || !element.hasAttribute(attr)) continue
      if (!shouldTranslateAttr(element, attr)) continue
      var value = element.getAttribute(attr)
      if (typeof value !== 'string' || !HAN.test(value)) continue
      var next = translateString(value)
      if (next !== value) element.setAttribute(attr, next)
    }
  }

  function walk(node) {
    if (!node) return
    if (node.nodeType === 3) {
      translateTextNode(node)
      return
    }
    if (node.nodeType !== 1) return
    var tag = node.tagName
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') return
    translateAttribute(node, null)
    var child = node.firstChild
    while (child) {
      var next = child.nextSibling
      walk(child)
      child = next
    }
  }

  function handle(records) {
    for (var i = 0; i < records.length; i++) {
      var record = records[i]
      if (record.type === 'characterData') {
        translateTextNode(record.target)
      } else if (record.type === 'attributes') {
        if (record.target && record.attributeName) translateAttribute(record.target, record.attributeName)
      } else if (record.type === 'childList') {
        for (var j = 0; j < record.addedNodes.length; j++) walk(record.addedNodes[j])
      }
    }
  }

  function patchCanvas(Context) {
    if (!Context || !Context.prototype) return
    var proto = Context.prototype
    var fill = proto.fillText
    if (typeof fill === 'function') {
      proto.fillText = function (text) {
        var args = Array.prototype.slice.call(arguments)
        if (typeof text === 'string') args[0] = translateString(text)
        return fill.apply(this, args)
      }
    }
    var stroke = proto.strokeText
    if (typeof stroke === 'function') {
      proto.strokeText = function (text) {
        var args = Array.prototype.slice.call(arguments)
        if (typeof text === 'string') args[0] = translateString(text)
        return stroke.apply(this, args)
      }
    }
    var measure = proto.measureText
    if (typeof measure === 'function') {
      proto.measureText = function (text) {
        return measure.call(this, typeof text === 'string' ? translateString(text) : text)
      }
    }
  }

  patchCanvas(window.CanvasRenderingContext2D)
  patchCanvas(window.OffscreenCanvasRenderingContext2D)
  if (typeof window.alert === 'function') {
    var nativeAlert = window.alert
    window.alert = function (message) {
      return nativeAlert.call(window, typeof message === 'string' ? translateString(message) : message)
    }
  }
  if (typeof window.confirm === 'function') {
    var nativeConfirm = window.confirm
    window.confirm = function (message) {
      return nativeConfirm.call(window, typeof message === 'string' ? translateString(message) : message)
    }
  }
  if (typeof window.prompt === 'function') {
    var nativePrompt = window.prompt
    window.prompt = function (message, fallback) {
      return nativePrompt.call(window, typeof message === 'string' ? translateString(message) : message, fallback)
    }
  }

  var observer = new MutationObserver(handle)
  observer.observe(document.documentElement, {
    childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS,
  })
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { walk(document.documentElement) })
  } else {
    walk(document.documentElement)
  }
})()
