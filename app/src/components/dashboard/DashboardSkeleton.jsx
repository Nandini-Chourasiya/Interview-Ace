export const DashboardSkeleton = ({ role = "developer" }) => {
  return (
    <div className="flex flex-col gap-5">
      <div className="skeleton h-[140px] w-full" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="skeleton h-[120px]" />
        <div className="skeleton h-[120px]" />
        <div className="skeleton h-[120px]" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="skeleton h-[260px] lg:col-span-8" />
        <div className="skeleton h-[260px] lg:col-span-4" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="skeleton h-[200px]" />
        <div className="skeleton h-[200px]" />
      </div>
    </div>
  );
};
