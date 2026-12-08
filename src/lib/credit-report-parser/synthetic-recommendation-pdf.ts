/** Fictional test data only. Never loads an actual client report. */
export async function syntheticRecommendationPdf(): Promise<File> {
  const { PDFDocument, StandardFonts } = await import("pdf-lib");
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page = pdf.addPage([612, 792]);
  const text = (value: string, x: number, y: number) =>
    page.drawText(value, { x, y, size: 9, font });
  const row = (y: number, label: string, a: string, b: string, c: string) => {
    if (label) text(label, 40, y);
    text(a, 220, y);
    text(b, 350, y);
    text(c, 480, y);
  };
  const headers = (y: number) => row(y, "", "TransUnion", "Experian", "Equifax");
  const date = new Date().toISOString().slice(0, 10).split("-");
  const printedDate = `${date[1]}/${date[2]}/${date[0]}`;
  text("SmartCredit Classic 3B Report", 40, 770);
  text("Credit Scores", 40, 740);
  headers(720);
  row(700, "", "701", "702", "703");
  text("VantageScore 3.0", 40, 680);
  text("Personal Information", 40, 660);
  headers(640);
  row(620, "Name", "SYNTHETIC PERSON", "SYNTHETIC PERSON", "SYNTHETIC PERSON");
  row(600, "Credit Report Date", printedDate, printedDate, printedDate);
  text("Summary", 40, 570);
  headers(550);
  row(530, "Total Accounts", "1", "1", "1");
  row(510, "Open Accounts", "1", "1", "1");
  row(490, "Closed Accounts", "0", "0", "0");
  row(470, "Delinquent", "0", "0", "0");
  row(450, "Inquiries (2 Years)", "0", "0", "0");
  text("Revolving Accounts", 40, 410);
  text("SYNTHETIC BANK", 40, 390);
  headers(370);
  row(350, "Account Number", "****1111", "****1111", "****1111");
  row(330, "Balance Owed", "$1,000", "$1,000", "$1,000");
  row(310, "Credit Limit", "$5,000", "$5,000", "$5,000");
  row(290, "Account Status", "Open", "Open", "Open");
  row(270, "Account Type", "Credit Card", "Credit Card", "Credit Card");
  row(250, "Account Description", "Individual", "Individual", "Individual");
  const bytes = await pdf.save();
  return new File([new Uint8Array(bytes)], "SYNTHETIC-TEST-DO-NOT-SAVE.pdf", {
    type: "application/pdf",
  });
}
