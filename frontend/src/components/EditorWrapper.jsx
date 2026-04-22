import React, { useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import EditorJS from '@editorjs/editorjs';
import Paragraph from '@editorjs/paragraph';
import Header from '@editorjs/header';
import List from '@editorjs/list';
import Quote from '@editorjs/quote';
import Image from '@editorjs/image';
import Table from '@editorjs/table';
import Code from '@editorjs/code';
import Delimiter from '@editorjs/delimiter';
import Warning from '@editorjs/warning';
import Marker from '@editorjs/marker';
import InlineCode from '@editorjs/inline-code';
import Underline from '@editorjs/underline';
import FontSizeInlineTool from '../editor/FontSizeInlineTool';
import { getToken } from '../services/auth';

const API_ROOT = import.meta.env.VITE_API_ROOT || 'http://localhost:5000';

// Simple Editor.js wrapper with ref forwarding
const EditorWrapper = forwardRef(({ data, onReady, holderId = 'editorjs' }, ref) => {
  const instanceRef = useRef(null);
  const isReadyRef = useRef(false);
  const mountedRef = useRef(false);

  useEffect(() => {
    // Prevent double initialization in Strict Mode
    if (mountedRef.current) {
      return;
    }
    mountedRef.current = true;

    const initEditor = async () => {
      // Clear the holder div to prevent double instances
      const holderElement = document.getElementById(holderId);
      if (holderElement) {
        holderElement.innerHTML = '';
      }
      
      const editor = new EditorJS({
        holder: holderId,
        data: data && data.blocks && data.blocks.length > 0 ? data : undefined,
        placeholder: 'Bắt đầu viết câu chuyện của bạn...',
        minHeight: 0,
      
      // Tools configuration - giống Word
      tools: {
        // Paragraph: khai báo rõ để thêm inlineToolbar
        paragraph: {
          class: Paragraph,
          inlineToolbar: ['fontSize', 'marker', 'inlineCode', 'underline'],
        },
        header: {
          class: Header,
          inlineToolbar: ['fontSize', 'marker', 'inlineCode', 'underline'],
          config: {
            placeholder: 'Nhập tiêu đề',
            levels: [1, 2, 3, 4, 5, 6],
            defaultLevel: 2
          }
        },
        image: {
          class: Image,
          config: {
            endpoints: {
              byFile: `${API_ROOT}/api/upload/uploadFile`,
              byUrl: `${API_ROOT}/api/upload/uploadUrl`
            },
            additionalRequestHeaders: {
              Authorization: `Bearer ${getToken()}`
            },
            field: 'image',
            types: 'image/*',
            captionPlaceholder: 'Mô tả ảnh...',
            buttonContent: 'Chọn ảnh',
            uploader: {
              uploadByFile(file) {
                const formData = new FormData();
                formData.append('image', file);
                
                return fetch(`${API_ROOT}/api/upload/uploadFile`, {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${getToken()}`
                  },
                  body: formData
                }).then(res => res.json());
              },
              uploadByUrl(url) {
                return fetch(`${API_ROOT}/api/upload/uploadUrl`, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${getToken()}`
                  },
                  body: JSON.stringify({ url })
                }).then(res => res.json());
              }
            }
          }
        },
        list: {
          class: List,
          inlineToolbar: true,
          config: {
            defaultStyle: 'unordered'
          }
        },
        quote: {
          class: Quote,
          inlineToolbar: true,
          config: {
            quotePlaceholder: 'Nhập trích dẫn',
            captionPlaceholder: 'Tác giả'
          }
        },
        table: {
          class: Table,
          inlineToolbar: true,
          config: {
            rows: 2,
            cols: 3,
          }
        },
        code: {
          class: Code,
          config: {
            placeholder: 'Nhập code'
          }
        },
        warning: {
          class: Warning,
          inlineToolbar: true,
          config: {
            titlePlaceholder: 'Tiêu đề',
            messagePlaceholder: 'Nội dung cảnh báo'
          }
        },
        delimiter: Delimiter,
        
        // Inline tools
        fontSize: {
          class: FontSizeInlineTool,
        },
        marker: {
          class: Marker,
          shortcut: 'CMD+SHIFT+M'
        },
        inlineCode: {
          class: InlineCode,
          shortcut: 'CMD+SHIFT+C'
        },
        underline: {
          class: Underline,
          shortcut: 'CMD+U'
        }
      },
      
      onReady: () => {
        isReadyRef.current = true;
        instanceRef.current = editor;
        if (onReady) onReady(editor);
      },
      onChange: async () => {
        // Optional: track changes
      }
    });
    };

    initEditor();

    return () => {
      if (instanceRef.current && instanceRef.current.destroy) {
        instanceRef.current.destroy();
        instanceRef.current = null;
      }
      isReadyRef.current = false;
    };
  }, []);

  // Update editor data when data prop changes
  useEffect(() => {
    if (instanceRef.current && isReadyRef.current && data) {
      instanceRef.current.render(data);
    }
  }, [data]);

  useImperativeHandle(ref, () => ({
    save: async () => {
      if (!instanceRef.current || !isReadyRef.current) {
        console.warn('Editor not ready');
        return null;
      }
      try {
        const saved = await instanceRef.current.save();
        return saved;
      } catch (err) {
        console.error('Editor save error', err);
        return null;
      }
    },
    clear: async () => {
      if (instanceRef.current && isReadyRef.current) {
        await instanceRef.current.clear();
      }
    }
  }));

  return (
    <div className="prose max-w-none">
      <div id={holderId} className="min-h-[400px]" />
    </div>
  );
});

EditorWrapper.displayName = 'EditorWrapper';

export default EditorWrapper;
