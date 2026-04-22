// src/editor/FontSizeInlineTool.js
export default class FontSizeInlineTool {
  static get isInline() {
    return true;
  }

  static get title() {
    return 'Size';
  }

  // Cho phép giữ lại span + style khi Editor.js sanitize dữ liệu
  static get sanitize() {
    return {
      span: {
        class: true,
        style: true,
      },
    };
  }

  constructor({ api }) {
    this.api = api;
    this.button = null;
    this.currentSize = '16px';

    // Các size cho dropdown
    this.sizes = ['8px', '10px', '12px', '14px', '16px', '18px', '20px', '24px', '28px', '32px', '36px', '48px'];
  }

  render() {
    // Inline tool thường chỉ là 1 button, nhưng ta dùng 1 <select>
    const wrapper = document.createElement('div');
    wrapper.style.display = 'inline-block';

    const select = document.createElement('select');
    select.style.fontSize = '13px';
    select.style.padding = '4px 8px';
    select.style.border = '1px solid #e2e8f0';
    select.style.borderRadius = '4px';
    select.style.cursor = 'pointer';
    select.style.backgroundColor = 'white';

    this.sizes.forEach((size) => {
      const opt = document.createElement('option');
      opt.value = size;
      opt.textContent = size.replace('px', '');
      if (size === this.currentSize) {
        opt.selected = true;
      }
      select.appendChild(opt);
    });

    select.addEventListener('change', (e) => {
      this.currentSize = e.target.value;
      this.applyToSelection();
    });

    wrapper.appendChild(select);
    this.button = wrapper;
    return wrapper;
  }

  // Editor.js sẽ gọi surround() khi tool được kích hoạt
  surround() {
    this.applyToSelection();
  }

  applyToSelection() {
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;

    const range = selection.getRangeAt(0);
    if (range.collapsed) return; // Không có gì được bôi đen

    const span = document.createElement('span');
    span.style.fontSize = this.currentSize;

    try {
      range.surroundContents(span);
      // Sau khi bọc, cập nhật selection cho đẹp
      selection.removeAllRanges();
      const newRange = document.createRange();
      newRange.selectNodeContents(span);
      selection.addRange(newRange);
    } catch (err) {
      console.error('Cannot apply font size to selection', err);
    }
  }

  // Không cần logic phức tạp ở đây, bỏ trống cũng được
  checkState() {}

  // Optional: icon để tool trông đẹp hơn trong inline toolbar
  static get toolboxIcon() {
    return `
      <svg width="16" height="16" viewBox="0 0 16 16">
        <text x="2" y="12" font-size="12" font-family="Arial" fill="currentColor">A</text>
      </svg>
    `;
  }
}
