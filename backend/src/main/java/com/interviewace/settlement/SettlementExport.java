package com.interviewace.settlement;

import com.interviewace.settlement.dto.SettlementDto;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * Accounting exports for the admin settlement queue. Column order matches the
 * on-screen table; amounts are exported in rupees for spreadsheet use.
 */
final class SettlementExport {

    private static final String[] HEADER = {
        "Settlement ID", "Session ID", "Professional", "Developer", "Domain", "Duration (min)",
        "Gross (₹)", "Commission %", "Commission (₹)", "Net (₹)",
        "Dev attendance %", "Pro attendance %", "Status", "Note", "UTR", "Payout method",
        "Paid at", "Created at"
    };

    private SettlementExport() {}

    private static Object[] row(SettlementDto s) {
        return new Object[] {
            s.id(), s.sessionId(), s.professionalName(), s.developerName(), s.domain(), s.durationMin(),
            s.grossPaise() / 100.0, s.commissionPct(), s.commissionPaise() / 100.0, s.netPaise() / 100.0,
            s.devAttendancePct(), s.proAttendancePct(), s.status(), s.note(), s.utr(),
            s.payoutMethod() == null ? "" : s.payoutMethod(),
            s.paidAt() == null ? "" : s.paidAt().toString(),
            s.createdAt() == null ? "" : s.createdAt().toString()
        };
    }

    static byte[] toCsv(List<SettlementDto> rows) {
        StringBuilder sb = new StringBuilder();
        appendCsvRow(sb, HEADER);
        for (SettlementDto s : rows) {
            Object[] cells = row(s);
            String[] out = new String[cells.length];
            for (int i = 0; i < cells.length; i++) out[i] = cells[i] == null ? "" : String.valueOf(cells[i]);
            appendCsvRow(sb, out);
        }
        // BOM so Excel opens the ₹ headers as UTF-8 instead of mojibake.
        byte[] bom = {(byte) 0xEF, (byte) 0xBB, (byte) 0xBF};
        byte[] body = sb.toString().getBytes(StandardCharsets.UTF_8);
        byte[] all = new byte[bom.length + body.length];
        System.arraycopy(bom, 0, all, 0, bom.length);
        System.arraycopy(body, 0, all, bom.length, body.length);
        return all;
    }

    private static void appendCsvRow(StringBuilder sb, String[] cells) {
        for (int i = 0; i < cells.length; i++) {
            if (i > 0) sb.append(',');
            sb.append('"').append(cells[i].replace("\"", "\"\"")).append('"');
        }
        sb.append("\r\n");
    }

    static byte[] toXlsx(List<SettlementDto> rows) {
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("Settlements");
            Row header = sheet.createRow(0);
            for (int i = 0; i < HEADER.length; i++) header.createCell(i).setCellValue(HEADER[i]);
            int r = 1;
            for (SettlementDto s : rows) {
                Row row = sheet.createRow(r++);
                Object[] cells = row(s);
                for (int c = 0; c < cells.length; c++) {
                    Cell cell = row.createCell(c);
                    Object v = cells[c];
                    if (v == null) cell.setBlank();
                    else if (v instanceof Number n) cell.setCellValue(n.doubleValue());
                    else cell.setCellValue(String.valueOf(v));
                }
            }
            for (int i = 0; i < HEADER.length; i++) sheet.autoSizeColumn(i);
            wb.write(out);
            return out.toByteArray();
        } catch (Exception e) {
            throw new IllegalStateException("Excel export failed: " + e.getMessage(), e);
        }
    }
}
