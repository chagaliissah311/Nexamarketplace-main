'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';

const MAX_FILE_SIZE = 25 * 1024 * 1024;
const IMAGEKIT_UPLOAD_URL = 'https://upload.imagekit.io/api/v1/files/upload';

export default function AdminEducationPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [institutions, setInstitutions] = useState([]);
  const [uploadAuth, setUploadAuth] = useState(null);

  const [mode, setMode] = useState('unit');
  const [selectedInstitution, setSelectedInstitution] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [selectedUnit, setSelectedUnit] = useState('');
  const [selectedDocument, setSelectedDocument] = useState('');
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef(null);

  const courses = selectedInstitution
    ? institutions.find((institution) => institution.id === selectedInstitution)?.courses || []
    : [];

  const units = selectedCourse
    ? courses.find((course) => course.id === selectedCourse)?.units || []
    : [];

  const documents = selectedInstitution
    ? institutions.find((institution) => institution.id === selectedInstitution)?.documents || []
    : [];

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/admin');
        if (!res.ok) {
          router.replace('/');
          return;
        }
        const data = await res.json();
        const isAuthorized = data?.authorized !== false && data?.isAdmin !== false;
        if (!isAuthorized) {
          router.replace('/');
          return;
        }
        setIsAdmin(true);
      } catch {
        router.replace('/');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [router]);

  useEffect(() => {
    if (!isAdmin) return;
    fetch('/api/admin/education/institutions')
      .then((res) => res.json())
      .then((data) => setInstitutions(data.institutions || []))
      .catch(() => setInstitutions([]));
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    fetch('/api/admin/education/upload-auth')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load upload auth');
        return res.json();
      })
      .then((data) => setUploadAuth(data))
      .catch(() => setUploadAuth(null));
  }, [isAdmin]);

  const validateFile = (file) => {
    if (!file) {
      toast.error('Please select a PDF file first.');
      return false;
    }
    if (file.type !== 'application/pdf') {
      toast.error('Only PDF files are allowed.');
      return false;
    }
    if (file.size > MAX_FILE_SIZE) {
      const maxMB = MAX_FILE_SIZE / (1024 * 1024);
      toast.error(`File size exceeds the maximum allowed size of ${maxMB}MB.`);
      return false;
    }
    return true;
  };

  const uploadToImageKit = async (file) => {
    if (!uploadAuth) {
      throw new Error('Upload credentials are not available. Please refresh the page.');
    }

    const { publicKey, signature, expire, token, urlEndpoint } = uploadAuth;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('fileName', `education-${Date.now()}.pdf`);
    formData.append('publicKey', publicKey);
    formData.append('signature', signature);
    formData.append('expire', String(expire));
    formData.append('token', token);
    formData.append('folder', 'education');

    const xhr = new XMLHttpRequest();
    const uploadPromise = new Promise((resolve, reject) => {
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          const percent = Math.round((event.loaded / event.total) * 100);
          setUploadProgress(percent);
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const data = JSON.parse(xhr.responseText);
            resolve(data);
          } catch {
            reject(new Error('Invalid response from storage provider.'));
          }
        } else {
          let message = 'Upload to storage failed.';
          try {
            const err = JSON.parse(xhr.responseText);
            message = err.message || message;
          } catch {
            // ignore parse error
          }
          reject(new Error(message));
        }
      });

      xhr.addEventListener('error', () => reject(new Error('Network error while uploading.')));
      xhr.addEventListener('abort', () => reject(new Error('Upload was aborted.')));

      xhr.open('POST', IMAGEKIT_UPLOAD_URL);
      xhr.send(formData);
    });

    return uploadPromise;
  };

  const handleUpload = async (event) => {
    event.preventDefault();

    const targetId = mode === 'unit' ? selectedUnit : selectedDocument;
    if (!targetId || !selectedFile) {
      toast.error('Select a target and PDF file first.');
      return;
    }

    if (!validateFile(selectedFile)) {
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    const toastId = toast.loading('Uploading PDF to storage...');

    try {
      const uploadResult = await uploadToImageKit(selectedFile);

      const pdfUrl = uploadResult.url || `${uploadAuth.urlEndpoint}/${uploadResult.filePath}`;
      const pdfFileId = uploadResult.fileId || uploadResult.filePath;

      const saveFormData = new FormData();
      saveFormData.append('type', mode);
      saveFormData.append('id', targetId);
      saveFormData.append('pdfUrl', pdfUrl);
      saveFormData.append('pdfFileId', pdfFileId);
      saveFormData.append('fileSize', String(selectedFile.size));

      const saveRes = await fetch('/api/admin/education', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: mode,
          id: targetId,
          pdfUrl,
          pdfFileId,
          fileSize: selectedFile.size,
        }),
      });

      const saveData = await saveRes.json();
      if (!saveRes.ok) {
        throw new Error(saveData.error || 'Failed to save document reference.');
      }

      toast.success('PDF uploaded and linked successfully.', { id: toastId });
      setSelectedFile(null);
      setUploadProgress(0);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    } catch (error) {
      toast.error(error.message || 'Upload failed', { id: toastId });
      setUploadProgress(0);
    } finally {
      setUploading(false);
    }
  };

  const resetCourseSelection = () => {
    setSelectedCourse('');
    setSelectedUnit('');
  };

  const resetDocumentSelection = () => {
    setSelectedDocument('');
  };

  if (loading) return <div className="p-8">Loading admin education tools...</div>;
  if (!isAdmin) return null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">Education documents</h1>
          <p className="mt-2 text-sm text-slate-600">
            Upload PDFs for course units or institution documents. Files are uploaded directly to storage for faster delivery.
          </p>
        </div>
        <Link href="/admin" className="text-sm font-semibold text-violet-600 hover:text-violet-500">← Back to admin</Link>
      </div>

      <form onSubmit={handleUpload} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-4 md:grid-cols-3">
          <label className="flex flex-col gap-2 text-sm text-slate-700">
            Institution
            <select
              value={selectedInstitution}
              onChange={(event) => {
                setSelectedInstitution(event.target.value);
                resetCourseSelection();
                resetDocumentSelection();
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              <option value="">Select institution</option>
              {institutions.map((institution) => (
                <option key={institution.id} value={institution.id}>
                  {institution.name}
                </option>
              ))}
            </select>
          </label>

          {mode === 'unit' ? (
            <>
              <label className="flex flex-col gap-2 text-sm text-slate-700">
                Course
                <select
                  value={selectedCourse}
                  onChange={(event) => {
                    setSelectedCourse(event.target.value);
                    setSelectedUnit('');
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                  disabled={!selectedInstitution}
                >
                  <option value="">Select course</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-2 text-sm text-slate-700">
                Unit
                <select
                  value={selectedUnit}
                  onChange={(event) => setSelectedUnit(event.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                  disabled={!selectedCourse}
                >
                  <option value="">Select unit</option>
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.title}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <label className="flex flex-col gap-2 text-sm text-slate-700 md:col-span-2">
              Document
              <select
                value={selectedDocument}
                onChange={(event) => setSelectedDocument(event.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                disabled={!selectedInstitution}
              >
                <option value="">Select document</option>
                {documents.map((document) => (
                  <option key={document.id} value={document.id}>
                    {document.title}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="radio"
              name="mode"
              checked={mode === 'unit'}
              onChange={() => {
                setMode('unit');
                resetDocumentSelection();
              }}
            />
            Course unit
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="radio"
              name="mode"
              checked={mode === 'document'}
              onChange={() => {
                setMode('document');
                resetCourseSelection();
              }}
            />
            Institution document
          </label>
        </div>

        <label className="mt-6 flex flex-col gap-2 text-sm text-slate-700">
          Upload PDF
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            onChange={(event) => setSelectedFile(event.target.files?.[0] || null)}
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2"
          />
        </label>

        {selectedFile && (
          <p className="mt-2 text-xs text-slate-500">
            Selected: {selectedFile.name} ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
          </p>
        )}

        {uploading && uploadProgress > 0 && (
          <div className="mt-4">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full bg-violet-600 transition-all duration-300"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-slate-500">Uploading... {uploadProgress}%</p>
          </div>
        )}

        <button
          type="submit"
          disabled={uploading || !((mode === 'unit' ? selectedUnit : selectedDocument) && selectedFile) || !uploadAuth}
          className="mt-6 inline-flex items-center rounded-full bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {uploading ? 'Uploading...' : 'Upload PDF'}
        </button>

        {!uploadAuth && (
          <p className="mt-2 text-xs text-red-500">Upload credentials are unavailable. Check ImageKit configuration.</p>
        )}
      </form>
    </div>
  );
}
