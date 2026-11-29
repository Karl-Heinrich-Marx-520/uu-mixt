function textContent(node) {
  if (!node) return '';
  if (node.type === 'text') return node.value || '';
  return (node.children || []).map(textContent).join('');
}

export default function rehypeMermaidSource() {
  return function transform(tree) {
    function walk(node) {
      if (!Array.isArray(node.children)) return;
      node.children = node.children.map((child) => {
        if (child.type === 'element' && child.tagName === 'pre') {
          const code = (child.children || []).find((item) => item.type === 'element' && item.tagName === 'code');
          const classes = code?.properties?.className || [];
          if (classes.includes('language-mermaid') || child.properties?.dataLanguage === 'mermaid') {
            const source = textContent(code).replace(/\n$/, '');
            return {
              type: 'element',
              tagName: 'figure',
              properties: { className: ['diagram-figure'] },
              children: [
                {
                  type: 'element',
                  tagName: 'div',
                  properties: { className: ['diagram-toolbar'] },
                  children: [
                    { type: 'element', tagName: 'span', properties: { className: ['diagram-label'] }, children: [{ type: 'text', value: 'MERMAID DIAGRAM' }] },
                    {
                      type: 'element',
                      tagName: 'div',
                      properties: { className: ['diagram-actions'] },
                      children: [
                        { type: 'element', tagName: 'button', properties: { type: 'button', className: ['diagram-action'], dataAction: 'diagram-copy', 'aria-label': '复制 Mermaid 源码' }, children: [{ type: 'text', value: '复制源码' }] },
                        { type: 'element', tagName: 'button', properties: { type: 'button', className: ['diagram-action'], dataAction: 'diagram-fullscreen', 'aria-label': '全屏查看图表' }, children: [{ type: 'text', value: '全屏' }] },
                      ],
                    },
                  ],
                },
                {
                  type: 'element',
                  tagName: 'div',
                  properties: { className: ['diagram-canvas'], role: 'img', ariaLabel: 'Mermaid 技术图表' },
                  children: [{ type: 'element', tagName: 'p', properties: { className: ['diagram-fallback'] }, children: [{ type: 'text', value: '图表将在此处显示，也可展开查看源码。' }] }],
                },
                {
                  type: 'element',
                  tagName: 'details',
                  properties: { className: ['diagram-source'] },
                  children: [
                    { type: 'element', tagName: 'summary', properties: {}, children: [{ type: 'text', value: '查看图表源码' }] },
                    { type: 'element', tagName: 'pre', properties: {}, children: [{ type: 'element', tagName: 'code', properties: {}, children: [{ type: 'text', value: source }] }] },
                  ],
                },
              ],
            };
          }
        }
        walk(child);
        return child;
      });
    }
    walk(tree);
  };
}
