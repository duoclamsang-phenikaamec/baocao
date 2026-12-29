export const TICKET_CATEGORIES={bug:'Lỗi phần mềm',access:'Tài khoản / quyền truy cập',data:'Dữ liệu / đồng bộ',feature:'Đề xuất tính năng',other:'Hỗ trợ khác'};
export const TICKET_PRIORITIES={low:'Thấp',normal:'Bình thường',high:'Cao',urgent:'Khẩn cấp'};
export const TICKET_STATUSES={new:'Mới',in_progress:'Đang xử lý',waiting:'Chờ phản hồi',resolved:'Đã giải quyết',closed:'Đã đóng'};
export const TICKET_MODULES=['Đăng nhập / tài khoản','Tổng quan / báo cáo','Can thiệp DLS','Hoạt động DLS','Rà soát chéo','Rà đơn ngoại trú','Tư vấn ngoại trú','Chấm công','Bảng kiểm quản lý thuốc','Danh mục / quản trị','Khác'];
export const ticketCode=id=>'IT-'+String(id).padStart(6,'0');
export const ticketOptions=map=>Object.entries(map).map(([code,label])=>({code,label}));
export const ticketTransitions=(status,isAdmin,isOwner)=>isAdmin?({new:['in_progress','waiting','resolved'],in_progress:['new','waiting','resolved'],waiting:['in_progress','resolved'],resolved:['in_progress','closed'],closed:['in_progress']}[status]||[]):isOwner?({resolved:['closed','in_progress'],closed:['in_progress']}[status]||[]):[];
