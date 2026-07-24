'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'react-hot-toast';

const MAX_FILE_SIZE = 25 * 1024 * 1024;

export default function AdminEducationPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [institutions, setInstitutions] = useState([]);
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

  async function refreshInstitutions() {
    const res = await fetch('/api/admin/education/institutions');
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to load education catalogue');
    setInstitutions(data.institutions || []);
  }

  const manageCatalogue = async (action, type, id, parentId, current = {}) => {
    const name = prompt(`${action === 'create' ? 'Name' : 'New name'}:`, current.name || current.title || '');
    if (!name) return;
    const slug = prompt('Slug (leave blank to generate):', current.slug || '');
    const description = prompt('Description (optional):', current.description || '') || '';
    const method = action === 'create' ? 'POST' : 'PATCH';
    const res = await fetch('/api/admin/education/catalogue', {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, id, parentId, name, slug, description }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Unable to ${action} item`);
    await refreshInstitutions();
    toast.success(`${type} ${action === 'create' ? 'created' : 'updated'}`);
  };

  const deleteCatalogueItem = async (type, id) => {
    if (!id || !confirm(`Delete this ${type}? This cannot be undone.`)) return;
    const res = await fetch('/api/admin/education/catalogue', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, id }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to delete item');
    await refreshInstitutions();
    toast.success(`${type} deleted`);
  };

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
    refreshInstitutions()
      .catch(() => setInstitutions([]));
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
      const formData = new FormData();
      formData.append('type', mode);
      formData.append('id', targetId);
      formData.append('file', selectedFile);
      formData.append('fileSize', String(selectedFile.size));

      const saveRes = await fetch('/api/admin/education', {
        method: 'POST',
        body: formData,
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
          disabled={uploading || !((mode === 'unit' ? selectedUnit : selectedDocument) && selectedFile)}
          className="mt-6 inline-flex items-center rounded-full bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {uploading ? 'Uploading...' : 'Upload PDF'}
        </button>
      </form>

      <section className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-slate-900">Manage education catalogue</h2>
        <p className="mt-1 text-sm text-slate-600">Create, edit, or remove the institutions and materials shown publicly in Education.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={() => manageCatalogue('create', 'institution')} className="rounded-full border border-violet-200 px-4 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50">Add institution</button>
          <button type="button" disabled={!selectedInstitution} onClick={() => manageCatalogue('create', 'course', null, selectedInstitution)} className="rounded-full border border-violet-200 px-4 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50 disabled:opacity-50">Add course</button>
          <button type="button" disabled={!selectedCourse} onClick={() => manageCatalogue('create', 'unit', null, selectedCourse)} className="rounded-full border border-violet-200 px-4 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50 disabled:opacity-50">Add unit</button>
          <button type="button" disabled={!selectedInstitution} onClick={() => manageCatalogue('create', 'document', null, selectedInstitution)} className="rounded-full border border-violet-200 px-4 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-50 disabled:opacity-50">Add document</button>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" disabled={!selectedInstitution} onClick={() => manageCatalogue('update', 'institution', selectedInstitution, null, institutions.find((item) => item.id === selectedInstitution))} className="text-sm font-semibold text-slate-700 disabled:opacity-50">Edit selected institution</button>
          <button type="button" disabled={!selectedCourse} onClick={() => manageCatalogue('update', 'course', selectedCourse, null, courses.find((item) => item.id === selectedCourse))} className="text-sm font-semibold text-slate-700 disabled:opacity-50">Edit selected course</button>
          <button type="button" disabled={!(mode === 'unit' ? selectedUnit : selectedDocument)} onClick={() => {
            const isUnit = mode === 'unit';
            const item = isUnit ? units.find((entry) => entry.id === selectedUnit) : documents.find((entry) => entry.id === selectedDocument);
            manageCatalogue('update', isUnit ? 'unit' : 'document', item?.id, null, item);
          }} className="text-sm font-semibold text-slate-700 disabled:opacity-50">Edit selected material</button>
          <button type="button" disabled={!(mode === 'unit' ? selectedUnit : selectedDocument)} onClick={() => deleteCatalogueItem(mode === 'unit' ? 'unit' : 'document', mode === 'unit' ? selectedUnit : selectedDocument)} className="text-sm font-semibold text-red-600 disabled:opacity-50">Delete selected material</button>
          <button type="button" disabled={!selectedCourse} onClick={() => deleteCatalogueItem('course', selectedCourse)} className="text-sm font-semibold text-red-600 disabled:opacity-50">Delete selected course</button>
          <button type="button" disabled={!selectedInstitution} onClick={() => deleteCatalogueItem('institution', selectedInstitution)} className="text-sm font-semibold text-red-600 disabled:opacity-50">Delete selected institution</button>
        </div>
      </section>
    </div>
  );
}
