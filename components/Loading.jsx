'use client'

const Loading = ({ label = 'Loading' }) => {
    return (
        <div className='flex min-h-[50vh] items-center justify-center px-6 py-16'>
            <div className='flex flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-white px-8 py-8 shadow-sm'>
                <div className='h-11 w-11 animate-spin rounded-full border-4 border-slate-200 border-t-violet-600'></div>
                <p className='text-sm font-medium text-slate-600'>{label}...</p>
            </div>
        </div>
    )
}

export default Loading