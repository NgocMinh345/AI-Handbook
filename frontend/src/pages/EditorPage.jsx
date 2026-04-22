import React, { useRef, useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import EditorWrapper from '../components/EditorWrapper';
import { booksApi, aiApi } from '../services/api';
import { clearToken } from '../services/auth';
import { FiSave, FiList, FiLogOut, FiZap, FiLoader, FiDownload, FiX } from 'react-icons/fi';
import html2pdf from 'html2pdf.js';
import { Document, Paragraph, TextRun, Packer, HeadingLevel, Table, TableCell, TableRow, ImageRun, AlignmentType, PageNumber, Footer } from 'docx';
import { saveAs } from 'file-saver';

export default function EditorPage() {
  const editorInstanceRef = useRef(null);
  const editorRef = useRef(null);
  const [title, setTitle] = useState('Sách mới');
  const [aiResult, setAiResult] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [currentBookId, setCurrentBookId] = useState(null);
  const [bookData, setBookData] = useState(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [useFullContext, setUseFullContext] = useState(false);
  const [coverImage, setCoverImage] = useState(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  useEffect(() => {
    const bookId = searchParams.get('bookId');
    if (bookId) {
      loadBook(bookId);
    }
  }, [searchParams]);

  async function loadBook(id) {
    try {
      const resp = await booksApi.get(id);
      setTitle(resp.data.title);
      setCurrentBookId(resp.data._id);
      setBookData(resp.data.content);
      setCoverImage(resp.data.coverImage || null);
    } catch (err) {
      console.error(err);
      alert('Không thể tải sách');
    }
  }

  async function saveBook() {
    setSaving(true);
    try {
      const data = await editorRef.current.save();
      if (!data || !data.blocks || data.blocks.length === 0) {
        alert('Vui lòng nhập nội dung sách');
        setSaving(false);
        return;
      }
      
      const bookPayload = { 
        title, 
        content: data,
        coverImage: coverImage
      };
      
      if (currentBookId) {
        await booksApi.update(currentBookId, bookPayload);
        alert('Đã cập nhật sách');
      } else {
        const resp = await booksApi.create(bookPayload);
        setCurrentBookId(resp.data._id);
        alert('Đã lưu sách mới');
      }
    } catch (err) {
      console.error(err);
      alert('Lưu thất bại: ' + (err.response?.data?.message || err.message));
    } finally {
      setSaving(false);
    }
  }

  async function useAi(endpoint) {
    let text = aiPrompt.trim();
    
    // Nếu chọn "Sử dụng nội dung đang viết", lấy toàn bộ text từ editor
    if (useFullContext && editorRef.current) {
      try {
        const editorData = await editorRef.current.save();
        const fullText = editorData.blocks
          .filter(block => block.type === 'paragraph' || block.type === 'header')
          .map(block => block.data.text || '')
          .join('\n\n');
        
        if (fullText.trim()) {
          text = aiPrompt ? `${fullText}\n\n---\n\n${aiPrompt}` : fullText;
        }
      } catch (err) {
        console.error('Cannot read editor content:', err);
      }
    }

    if (!text) {
      alert('Vui lòng nhập nội dung hoặc bật "Sử dụng nội dung đang viết"');
      return;
    }

    setAiLoading(true);
    setAiResult('Đang xử lý...');
    
    try {
      const resp = await aiApi[endpoint]({ text });
      setAiResult(resp.data.result || resp.data);
    } catch (err) {
      console.error(err);
      const errorMsg = err.response?.data?.detail || err.response?.data?.message || 'Không thể gọi AI';
      setAiResult(`❌ Lỗi: ${errorMsg}\n\nKiểm tra:\n- OPENROUTER_API_KEY trong backend/.env\n- Backend đang chạy\n- Tài khoản OpenRouter có credit`);
    } finally {
      setAiLoading(false);
    }
  }

  function handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    // Kiểm tra file có phải là ảnh không
    if (!file.type.startsWith('image/')) {
      alert('Vui lòng chọn file ảnh');
      return;
    }

    // Kiểm tra kích thước file (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('Kích thước ảnh không được vượt quá 5MB');
      return;
    }

    // Đọc file và convert thành base64 URL để hiển thị preview
    const reader = new FileReader();
    reader.onloadend = () => {
      setCoverImage(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function exportToPDF() {
  try {
    const editorData = await editorRef.current.save();
    if (!editorData || !editorData.blocks || editorData.blocks.length === 0) {
      alert('Không có nội dung để export');
      return;
    }

    // 1. Tạo DOM CHỈ CHỨA NỘI DUNG (KHÔNG cover)
    const contentDiv = document.createElement('div');
    contentDiv.style.cssText = `
      font-family: "Times New Roman", serif;
      padding: 20mm 15mm 20mm 30mm;
      box-sizing: border-box;
      width: 210mm;
    `;

    // Tiêu đề
    const titleH1 = document.createElement('h1');
    titleH1.textContent = title;
    titleH1.style.cssText = 'font-size: 24px; margin-bottom: 20px;';
    contentDiv.appendChild(titleH1);

    // Thêm nội dung blocks (giữ nguyên logic bạn đang dùng)
    editorData.blocks.forEach(block => {
      let element;

      if (block.type === 'header') {
        const level = block.data.level || 2;
        element = document.createElement(`h${level}`);
        element.innerHTML = block.data.text || '';
        element.style.cssText = `font-size: ${20 - level * 2}px; margin: 15px 0;`;
      } else if (block.type === 'paragraph') {
        element = document.createElement('p');
        element.innerHTML = block.data.text || '';
        element.style.cssText = 'font-size: 14px; line-height: 1.6; margin: 10px 0;';
      } else if (block.type === 'quote') {
        element = document.createElement('blockquote');
        element.innerHTML = block.data.text || '';
        element.style.cssText = 'border-left: 4px solid #ccc; padding-left: 15px; margin: 15px 0; font-style: italic;';
      } else if (block.type === 'image' && block.data.file && block.data.file.url) {
        element = document.createElement('div');
        element.style.cssText = 'text-align: center; margin: 20px 0;';
        const img = document.createElement('img');
        img.src = block.data.file.url;
        img.crossOrigin = 'anonymous';
        img.style.cssText = 'max-width: 100%; height: auto;';
        element.appendChild(img);

        if (block.data.caption) {
          const caption = document.createElement('p');
          caption.textContent = block.data.caption;
          caption.style.cssText = 'font-size: 12px; color: #666; margin-top: 5px; font-style: italic;';
          element.appendChild(caption);
        }
      } else if (block.type === 'table' && block.data.content) {
        element = document.createElement('table');
        element.style.cssText = 'width: 100%; border-collapse: collapse; margin: 15px 0;';
        block.data.content.forEach(row => {
          const tr = document.createElement('tr');
          row.forEach(cell => {
            const td = document.createElement('td');
            td.innerHTML = cell || '';
            td.style.cssText = 'border: 1px solid #ccc; padding: 8px;';
            tr.appendChild(td);
          });
          element.appendChild(tr);
        });
      } else if (block.type === 'code' && block.data.code) {
        const pre = document.createElement('pre');
        pre.style.cssText = 'background: #f4f4f4; padding: 10px; border-radius: 5px; margin: 15px 0; overflow-x: auto;';
        const code = document.createElement('code');
        code.textContent = block.data.code;
        pre.appendChild(code);
        element = pre;
      } else if (block.type === 'delimiter') {
        element = document.createElement('div');
        element.textContent = '* * *';
        element.style.cssText = 'text-align: center; margin: 20px 0; font-size: 24px;';
      } else if (block.type === 'warning' && block.data.message) {
        element = document.createElement('div');
        element.innerHTML = block.data.message;
        element.style.cssText = 'background: #fff3cd; border-left: 4px solid #ffc107; padding: 10px; margin: 15px 0;';
      }

      if (element) contentDiv.appendChild(element);
    });

    document.body.appendChild(contentDiv);

    // 2. Dùng html2pdf render NỘI DUNG trước
    const opt = {
      margin: 0,
      filename: `${title}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        logging: false,
      },
      jsPDF: {
        unit: 'mm',
        format: 'a4',
        orientation: 'portrait',
      },
      pagebreak: {
        mode: ['css', 'legacy'],
      },
    };

    const worker = html2pdf().set(opt).from(contentDiv);
    const pdf = await worker.toPdf().get('pdf');

    // Xoá DOM tạm
    document.body.removeChild(contentDiv);

    // 3. Nếu có coverImage → chèn TRANG BÌA full-page bằng jsPDF
    if (coverImage) {
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();

      // Thêm trang mới ở đầu
      pdf.insertPage(1);
      pdf.setPage(1);

      const imgType = coverImage.startsWith('data:image/png') ? 'PNG' : 'JPEG';

      pdf.addImage(
        coverImage,
        imgType,
        0,
        0,
        pageWidth,
        pageHeight
      );
    }

    // 4. Thêm số trang (bỏ numer trên bìa nếu muốn)
    const totalPages = pdf.internal.getNumberOfPages();
    const startPage = coverImage ? 2 : 1;

    for (let i = startPage; i <= totalPages; i++) {
      pdf.setPage(i);
      pdf.setFontSize(10);
      pdf.setTextColor(100);
      const pageNumber = coverImage ? i - 1 : i;
      pdf.text(`${pageNumber}`, pdf.internal.pageSize.getWidth() / 2, 287, {
        align: 'center',
      });
    }

    pdf.save(`${title}.pdf`);
    setShowExportModal(false);
  } catch (err) {
    console.error('Export PDF error:', err);
    alert('Lỗi khi export PDF: ' + err.message);
  }
}


  async function exportToWord() {
    try {
      const editorData = await editorRef.current.save();
      if (!editorData || !editorData.blocks || editorData.blocks.length === 0) {
        alert('Không có nội dung để export');
        return;
      }

      // Helper: Fetch image và convert sang base64
      const fetchImageAsBase64 = async (url) => {
        try {
          const response = await fetch(url);
          const blob = await response.blob();
          return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
        } catch (err) {
          console.error('Error fetching image:', err);
          return null;
        }
      };

      // Pre-load tất cả images (bao gồm cả cover image)
      const allImagePromises = [];
      let coverImageData = null;
      
      // Load cover image nếu có
      if (coverImage) {
        allImagePromises.push(
          fetchImageAsBase64(coverImage).then(data => {
            coverImageData = data;
          })
        );
      }
      
      // Load content images
      const imagePromises = editorData.blocks
        .filter(block => block.type === 'image' && block.data.file && block.data.file.url)
        .map(block => fetchImageAsBase64(block.data.file.url));
      
      allImagePromises.push(...imagePromises);
      
      await Promise.all(allImagePromises);
      const imageBase64List = await Promise.all(imagePromises);
      let imageIndex = 0;

      // Helper function để parse HTML text và tạo TextRun với format
      const parseHtmlToTextRuns = (htmlText) => {
        if (!htmlText) return [new TextRun('')];
        
        // Strip HTML tags để lấy plain text nếu không có format đặc biệt
        const stripHtml = (html) => {
          const tmp = document.createElement('div');
          tmp.innerHTML = html;
          return tmp.textContent || tmp.innerText || '';
        };
        
        // Kiểm tra xem có HTML tags không
        if (!htmlText.includes('<')) {
          return [new TextRun(htmlText)];
        }
        
        // Tạo temporary element để parse HTML
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = htmlText;
        
        const textRuns = [];
        
        // Traverse tất cả nodes với context format
        const traverse = (node, inheritedFormat = {}) => {
          if (node.nodeType === Node.TEXT_NODE) {
            const text = node.textContent;
            if (text && text.length > 0) {
              const runOptions = { text };
              
              // Apply inherited format
              if (inheritedFormat.size) runOptions.size = inheritedFormat.size;
              if (inheritedFormat.bold) runOptions.bold = true;
              if (inheritedFormat.italics) runOptions.italics = true;
              if (inheritedFormat.underline) runOptions.underline = inheritedFormat.underline;
              if (inheritedFormat.highlight) runOptions.highlight = inheritedFormat.highlight;
              if (inheritedFormat.font) runOptions.font = inheritedFormat.font;
              
              textRuns.push(new TextRun(runOptions));
            }
          } else if (node.nodeType === Node.ELEMENT_NODE) {
            const element = node;
            const currentFormat = { ...inheritedFormat };
            
            // Check inline styles - QUAN TRỌNG
            if (element.style && element.style.fontSize) {
              const fontSizeStr = element.style.fontSize;
              const pxSize = parseFloat(fontSizeStr);
              
              // Convert px to half-points: 1pt = 1.333px, so 1px = 0.75pt
              // Word uses half-points, so multiply by 2
              // Formula: (px / 1.333) * 2 = px * 1.5
              currentFormat.size = Math.round(pxSize * 1.5);
              
              console.log(`Font size detected: ${fontSizeStr} → ${currentFormat.size} half-points`);
            }
            
            // Check tags
            if (element.tagName === 'B' || element.tagName === 'STRONG') {
              currentFormat.bold = true;
            }
            if (element.tagName === 'I' || element.tagName === 'EM') {
              currentFormat.italics = true;
            }
            if (element.tagName === 'U') {
              currentFormat.underline = { type: 'single' };
            }
            if (element.tagName === 'MARK') {
              currentFormat.highlight = 'yellow';
            }
            if (element.tagName === 'CODE') {
              currentFormat.font = 'Courier New';
            }
            
            // Traverse children with current format
            element.childNodes.forEach(child => traverse(child, currentFormat));
          }
        };
        
        tempDiv.childNodes.forEach(node => traverse(node));
        
        return textRuns.length > 0 ? textRuns : [new TextRun(htmlText)];
      };

      const children = [];
      
      // Thêm tiêu đề
      children.push(
        new Paragraph({
          text: title,
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 200 }
        })
      );

      // Thêm nội dung
      editorData.blocks.forEach(block => {
        if (block.type === 'header') {
          const textRuns = parseHtmlToTextRuns(block.data.text);
          children.push(
            new Paragraph({
              children: textRuns,
              heading: HeadingLevel.HEADING_2,
              spacing: { before: 200, after: 100 }
            })
          );
        } else if (block.type === 'paragraph') {
          const textRuns = parseHtmlToTextRuns(block.data.text);
          children.push(
            new Paragraph({
              children: textRuns,
              spacing: { after: 100 }
            })
          );
        } else if (block.type === 'quote') {
          const textRuns = parseHtmlToTextRuns(block.data.text);
          children.push(
            new Paragraph({
              children: textRuns,
              italics: true,
              spacing: { after: 100 }
            })
          );
        } else if (block.type === 'table' && block.data.content) {
          // Xử lý Table
          try {
            const tableRows = block.data.content.map(rowData => {
              const cells = rowData.map(cellText => {
                return new TableCell({
                  children: [new Paragraph({ children: parseHtmlToTextRuns(cellText) })],
                });
              });
              return new TableRow({ children: cells });
            });

            children.push(
              new Table({
                rows: tableRows,
                width: { size: 100, type: 'pct' }
              })
            );
            
            // Thêm spacing sau table
            children.push(new Paragraph({ text: '', spacing: { after: 100 } }));
          } catch (err) {
            console.error('Error exporting table:', err);
          }
        } else if (block.type === 'image' && block.data.file && block.data.file.url) {
          // Xử lý Image
          try {
            const imageBase64 = imageBase64List[imageIndex++];
            
            if (imageBase64) {
              // Tách base64 data (remove data:image/...;base64,)
              const base64Data = imageBase64.split(',')[1];
              
              // Chuyển base64 string thành Uint8Array cho browser
              const binaryString = atob(base64Data);
              const bytes = new Uint8Array(binaryString.length);
              for (let i = 0; i < binaryString.length; i++) {
                bytes[i] = binaryString.charCodeAt(i);
              }
              
              // Thêm image vào document
              children.push(
                new Paragraph({
                  children: [
                    new ImageRun({
                      data: bytes,
                      transformation: {
                        width: 400,
                        height: 300,
                      },
                    })
                  ],
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 50 }
                })
              );
              
              // Thêm caption nếu có
              if (block.data.caption) {
                children.push(
                  new Paragraph({
                    children: [new TextRun({ text: block.data.caption, italics: true, size: 20 })],
                    alignment: AlignmentType.CENTER,
                    spacing: { after: 100 }
                  })
                );
              }
            } else {
              // Fallback nếu không load được ảnh
              children.push(
                new Paragraph({
                  children: [new TextRun({ text: `[Không thể tải ảnh: ${block.data.caption || 'Không có mô tả'}]`, italics: true })],
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 100 }
                })
              );
            }
          } catch (err) {
            console.error('Error exporting image:', err);
            children.push(
              new Paragraph({
                children: [new TextRun({ text: `[Lỗi xuất ảnh]`, italics: true })],
                alignment: AlignmentType.CENTER,
                spacing: { after: 100 }
              })
            );
          }
        } else if (block.type === 'code' && block.data.code) {
          // Xử lý Code block
          children.push(
            new Paragraph({
              children: [new TextRun({ text: block.data.code, font: 'Courier New' })],
              spacing: { after: 100 }
            })
          );
        } else if (block.type === 'delimiter') {
          // Xử lý Delimiter
          children.push(
            new Paragraph({
              children: [new TextRun('***')],
              alignment: AlignmentType.CENTER,
              spacing: { before: 100, after: 100 }
            })
          );
        } else if (block.type === 'warning' && block.data.message) {
          // Xử lý Warning
          children.push(
            new Paragraph({
              children: [
                new TextRun({ text: '⚠️ ', bold: true }),
                ...parseHtmlToTextRuns(block.data.title || 'Cảnh báo'),
              ],
              spacing: { after: 50 }
            })
          );
          children.push(
            new Paragraph({
              children: parseHtmlToTextRuns(block.data.message),
              spacing: { after: 100 }
            })
          );
        }
      });

      // Tạo sections: Cover page + Content pages
      const sections = [];
      
      // Section 1: Cover page (nếu có)
      if (coverImageData) {
        const base64Data = coverImageData.split(',')[1];
        const binaryString = atob(base64Data);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        
        sections.push({
          properties: {
            page: {
              margin: { top: 0, right: 0, bottom: 0, left: 0 }
            }
          },
          children: [
            new Paragraph({
              children: [
                new ImageRun({
                  data: bytes,
                  transformation: {
                    width: 595,  // A4 width in points
                    height: 842, // A4 height in points
                  },
                })
              ],
              alignment: AlignmentType.CENTER,
            })
          ]
        });
      }
      
      // Section 2: Content với page numbering
      sections.push({
        properties: {},
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    children: [PageNumber.CURRENT],
                  })
                ],
              })
            ],
          })
        },
        children: children
      });

      const doc = new Document({
        sections: sections
      });

      const blob = await Packer.toBlob(doc);
      saveAs(blob, `${title}.docx`);
      setShowExportModal(false);
    } catch (err) {
      console.error('Export Word error:', err);
      alert('Lỗi khi export Word');
    }
  }

  function logout() {
    clearToken();
    navigate('/login');
  }

  async function insertBlock(type, data = {}) {
    if (!editorInstanceRef.current) {
      alert('Editor chưa sẵn sàng');
      return;
    }

    try {
      const currentBlockIndex = editorInstanceRef.current.blocks.getCurrentBlockIndex();
      const insertIndex = currentBlockIndex >= 0 ? currentBlockIndex + 1 : editorInstanceRef.current.blocks.getBlocksCount();
      
      await editorInstanceRef.current.blocks.insert(type, data, {}, insertIndex, true);
      
      // Focus vào block mới
      setTimeout(() => {
        editorInstanceRef.current.caret.setToBlock(insertIndex);
      }, 100);
    } catch (err) {
      console.error('Insert block error:', err);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 flex-1">
              <h1 className="text-xl font-bold text-indigo-600">AIbook</h1>
              <input
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="flex-1 max-w-md px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                placeholder="Tiêu đề sách..."
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={saveBook}
                disabled={saving}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg transition disabled:opacity-50"
              >
                <FiSave />
                {saving ? 'Đang lưu...' : 'Lưu sách'}
              </button>
              <button
                onClick={() => setShowExportModal(true)}
                className="flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg transition"
              >
                <FiDownload />
                Export
              </button>
              <button
                onClick={() => navigate('/books')}
                className="flex items-center gap-2 bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg transition"
              >
                <FiList />
                Lịch sử
              </button>
              <button
                onClick={logout}
                className="flex items-center gap-2 bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg transition"
              >
                <FiLogOut />
                Đăng xuất
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="flex gap-6">
          {/* Custom Toolbar bên trái */}
          <div className="w-64 flex-shrink-0">
            <div className="bg-white rounded-xl shadow-sm border p-4 sticky top-24">
              <h3 className="text-sm font-semibold text-gray-900 mb-3">📝 Công cụ soạn thảo</h3>
              <div className="space-y-2">
                <button
                  onClick={() => insertBlock('paragraph')}
                  className="w-full text-left px-3 py-2 hover:bg-gray-100 rounded-lg text-sm transition flex items-center gap-2"
                >
                  <span>📄</span> Đoạn văn
                </button>
                <button
                  onClick={() => insertBlock('header', { level: 2 })}
                  className="w-full text-left px-3 py-2 hover:bg-gray-100 rounded-lg text-sm transition flex items-center gap-2"
                >
                  <span className="font-bold">H</span> Tiêu đề
                </button>
                <button
                  onClick={() => insertBlock('quote')}
                  className="w-full text-left px-3 py-2 hover:bg-gray-100 rounded-lg text-sm transition flex items-center gap-2"
                >
                  <span>"</span> Trích dẫn
                </button>
                <button
                  onClick={() => insertBlock('image')}
                  className="w-full text-left px-3 py-2 hover:bg-gray-100 rounded-lg text-sm transition flex items-center gap-2"
                >
                  <span>🖼️</span> Hình ảnh
                </button>
                <button
                  onClick={() => insertBlock('table')}
                  className="w-full text-left px-3 py-2 hover:bg-gray-100 rounded-lg text-sm transition flex items-center gap-2"
                >
                  <span>⊞</span> Bảng
                </button>
                <button
                  onClick={() => insertBlock('code')}
                  className="w-full text-left px-3 py-2 hover:bg-gray-100 rounded-lg text-sm transition flex items-center gap-2"
                >
                  <span>&lt;/&gt;</span> Code
                </button>
                <button
                  onClick={() => insertBlock('warning')}
                  className="w-full text-left px-3 py-2 hover:bg-gray-100 rounded-lg text-sm transition flex items-center gap-2"
                >
                  <span>⚠️</span> Cảnh báo
                </button>
                <button
                  onClick={() => insertBlock('delimiter')}
                  className="w-full text-left px-3 py-2 hover:bg-gray-100 rounded-lg text-sm transition flex items-center gap-2"
                >
                  <span>***</span> Phân cách
                </button>
              </div>
            </div>
          </div>

          {/* Editor area */}
          <div className="flex-1">
            <EditorWrapper 
              ref={editorRef} 
              data={bookData}
              onReady={(instance) => {
                editorInstanceRef.current = instance;
              }}
            />
          </div>

          {/* AI Sidebar */}
          <div className="w-80 space-y-4">
            <div className="bg-white rounded-xl shadow-sm border p-6">
              <div className="flex items-center gap-2 mb-4">
                <FiZap className="text-indigo-600 text-xl" />
                <h3 className="text-lg font-semibold text-gray-900">AI Tools</h3>
              </div>

              {/* AI Prompt Input */}
              <div className="mb-4 space-y-3">
                <textarea
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Nhập yêu cầu của bạn cho AI..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none text-sm resize-none"
                  rows={3}
                />
                
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useFullContext}
                    onChange={(e) => setUseFullContext(e.target.checked)}
                    className="rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Sử dụng nội dung đang viết làm ngữ cảnh</span>
                </label>
              </div>
              
              <div className="space-y-2">
                <button
                  onClick={() => useAi('suggestPlot')}
                  disabled={aiLoading}
                  className="w-full text-left px-4 py-3 bg-gradient-to-r from-purple-50 to-pink-50 hover:from-purple-100 hover:to-pink-100 rounded-lg transition border border-purple-200 text-gray-700 font-medium disabled:opacity-50"
                >
                  🎭 Gợi ý cốt truyện
                </button>
                <button
                  onClick={() => useAi('suggestCharacters')}
                  disabled={aiLoading}
                  className="w-full text-left px-4 py-3 bg-gradient-to-r from-blue-50 to-cyan-50 hover:from-blue-100 hover:to-cyan-100 rounded-lg transition border border-blue-200 text-gray-700 font-medium disabled:opacity-50"
                >
                  👤 Gợi ý nhân vật
                </button>
                <button
                  onClick={() => useAi('suggestLocations')}
                  disabled={aiLoading}
                  className="w-full text-left px-4 py-3 bg-gradient-to-r from-green-50 to-emerald-50 hover:from-green-100 hover:to-emerald-100 rounded-lg transition border border-green-200 text-gray-700 font-medium disabled:opacity-50"
                >
                  🗺️ Gợi ý địa danh
                </button>
                <button
                  onClick={() => useAi('expandText')}
                  disabled={aiLoading}
                  className="w-full text-left px-4 py-3 bg-gradient-to-r from-orange-50 to-amber-50 hover:from-orange-100 hover:to-amber-100 rounded-lg transition border border-orange-200 text-gray-700 font-medium disabled:opacity-50"
                >
                  📝 Viết dài thêm
                </button>
                <button
                  onClick={() => useAi('summarizeText')}
                  disabled={aiLoading}
                  className="w-full text-left px-4 py-3 bg-gradient-to-r from-indigo-50 to-purple-50 hover:from-indigo-100 hover:to-purple-100 rounded-lg transition border border-indigo-200 text-gray-700 font-medium disabled:opacity-50"
                >
                  ✂️ Rút gọn / tóm tắt
                </button>
                <label className="w-full text-left px-4 py-3 bg-gradient-to-r from-rose-50 to-pink-50 hover:from-rose-100 hover:to-pink-100 rounded-lg transition border border-rose-200 text-gray-700 font-medium cursor-pointer flex items-center justify-between">
                  <span>🖼️ Thêm ảnh bìa</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Cover Image Preview */}
              <div className="mt-4 border-2 border-dashed border-gray-300 rounded-lg p-4 bg-white min-h-56 flex items-center justify-center">
                {coverImage ? (
                  <div className="relative w-full h-full">
                    <img
                      src={coverImage}
                      alt="Preview ảnh bìa"
                      className="w-full h-full rounded-lg object-contain"
                      onError={(e) => {
                        e.target.src = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22300%22 height=%22400%22%3E%3Crect fill=%22%23ddd%22 width=%22300%22 height=%22400%22/%3E%3Ctext x=%2250%25%22 y=%2250%25%22 text-anchor=%22middle%22 dy=%22.3em%22 font-family=%22Arial%22 font-size=%2216%22 fill=%22%23999%22%3EImage failed to load%3C/text%3E%3C/svg%3E';
                      }}
                    />
                    <button
                      onClick={() => setCoverImage(null)}
                      className="absolute top-2 right-2 bg-red-500 hover:bg-red-600 text-white rounded-full w-7 h-7 flex items-center justify-center text-sm font-bold shadow-lg"
                    >
                      ✕
                    </button>
                  </div>
                ) : (
                  <div className="text-center text-gray-400">
                    <p className="text-sm">📷 Chưa có ảnh bìa preview</p>
                    <p className="text-xs mt-1">Bấm "Thêm ảnh bìa" để tải lên</p>
                  </div>
                )}
              </div>

              <div className="mt-4 p-3 bg-gray-50 rounded-lg text-sm text-gray-600">
                <p>💡 <strong>Mẹo:</strong></p>
                <ul className="mt-2 space-y-1 text-xs">
                  <li>• Nhập mô tả ngắn về ý tưởng</li>
                  <li>• Hoặc bật checkbox để AI đọc toàn bộ nội dung</li>
                  <li>• Kết hợp cả hai để AI hiểu rõ hơn</li>
                </ul>
              </div>
            </div>

            {/* AI Result */}
            {aiResult && (
              <div className="bg-white rounded-xl shadow-sm border p-6">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-semibold text-gray-900">Kết quả AI</h4>
                  {aiLoading && <FiLoader className="animate-spin text-indigo-600" />}
                </div>
                <div className="bg-gray-50 rounded-lg p-4 text-sm text-gray-700 whitespace-pre-wrap max-h-96 overflow-y-auto">
                  {aiResult}
                </div>
                <button
                  onClick={() => navigator.clipboard.writeText(aiResult)}
                  className="mt-3 w-full bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg transition text-sm"
                >
                  📋 Copy kết quả
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Export Modal */}
      {showExportModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl shadow-2xl p-6 max-w-md w-full mx-4">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-semibold text-gray-900">Export sách</h3>
              <button
                onClick={() => setShowExportModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <FiX className="text-2xl" />
              </button>
            </div>
            
            <p className="text-gray-600 mb-6">Chọn định dạng file để export:</p>
            
            <div className="space-y-3">
              <button
                onClick={exportToPDF}
                className="w-full flex items-center justify-center gap-3 bg-red-600 hover:bg-red-700 text-white px-6 py-4 rounded-lg transition"
              >
                <FiDownload className="text-xl" />
                <span className="text-lg font-medium">Export PDF</span>
              </button>
              
              <button
                onClick={exportToWord}
                className="w-full flex items-center justify-center gap-3 bg-blue-600 hover:bg-blue-700 text-white px-6 py-4 rounded-lg transition"
              >
                <FiDownload className="text-xl" />
                <span className="text-lg font-medium">Export Word (.docx)</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
