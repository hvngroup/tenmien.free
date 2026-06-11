/**
 * Đuôi .vn theo địa giới hành chính (tỉnh/thành) — VNDrop/tenmienfree.vn LOẠI BỎ
 * khỏi feed, dropdown filter, và gợi ý AI (ít giá trị đầu tư, gây nhiễu danh sách).
 * Dạng tldType lưu trong DB là phần sau dấu chấm đầu, vd "hanoi.vn".
 */
export const CITY_TLDS: string[] = [
  'angiang.vn', 'bacgiang.vn', 'backan.vn', 'baclieu.vn', 'bacninh.vn',
  'baria-vungtau.vn', 'vungtau.vn', 'bentre.vn', 'binhdinh.vn', 'binhduong.vn',
  'binhphuoc.vn', 'binhthuan.vn', 'camau.vn', 'cantho.vn', 'caobang.vn',
  'daklak.vn', 'daknong.vn', 'danang.vn', 'dienbien.vn', 'dongnai.vn',
  'dongthap.vn', 'gialai.vn', 'hagiang.vn', 'haiduong.vn', 'haiphong.vn',
  'hanam.vn', 'hanoi.vn', 'hatinh.vn', 'haugiang.vn',
  'hcm.vn', 'tphcm.vn', 'thanhphohochiminh.vn', 'thanhphohanoi.vn',
  'hoabinh.vn', 'hue.vn', 'thuathienhue.vn', 'hungyen.vn', 'khanhhoa.vn',
  'kiengiang.vn', 'kontum.vn', 'laichau.vn', 'lamdong.vn', 'langson.vn',
  'laocai.vn', 'longan.vn', 'namdinh.vn', 'nghean.vn', 'ninhbinh.vn',
  'ninhthuan.vn', 'phutho.vn', 'phuyen.vn', 'quangbinh.vn', 'quangnam.vn',
  'quangngai.vn', 'quangninh.vn', 'quangtri.vn', 'soctrang.vn', 'sonla.vn',
  'tayninh.vn', 'thaibinh.vn', 'thainguyen.vn', 'thanhhoa.vn', 'tiengiang.vn',
  'travinh.vn', 'tuyenquang.vn', 'vinhlong.vn', 'vinhphuc.vn', 'yenbai.vn',
];

export const CITY_TLD_SET = new Set(CITY_TLDS);
