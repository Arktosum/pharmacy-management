import { useEffect, useState } from "react";
import { ORIGIN, isBetween, setState } from "../components/Utils";

import axios from "axios";
import { useAppDispatch, useAppSelector } from "../hooks";
import {
  deleteLogItem,
  LogItem,
  StockLog,
  updateLogItem,
} from "../redux/logSlice";
import moment from "moment";
import { updateStockCount } from "../redux/stockSlice";
import { toast } from "react-toastify";

function ExcelColumns({
  excelData,
  setexcelData,
}: {
  excelData: string[][];
  setexcelData: (data: string[][]) => void;
}) {
  function updateColumns(row: number, col: number, val: string) {
    excelData[row][col] = val;
    axios.post(ORIGIN + "/excels/", excelData).then((response) => {
      setexcelData(response.data);
    });
  }

  const copyToExcel = () => {
    const tsvData = excelData
      .slice(0, 40)
      .map((row: string[]) => `${row[0] || ""}\t${row[1] || ""}`)
      .join("\n");

    navigator.clipboard.writeText(tsvData).then(() => {
      toast.success("Data Copied to clipboard!");
    });
  };

  // Clear ONLY rows 0-39 (40 rows), leave 40-49 untouched
  const clearMainData = () => {
    const choice = prompt("Sure to delete? y/n");
    if (choice != "y") return;
    const clearedData = [...excelData];
    for (let i = 0; i < 40; i++) {
      // Only first 40 rows
      clearedData[i][0] = "";
      clearedData[i][1] = "";
    }
    // Rows 40-49 remain unchanged

    axios.post(ORIGIN + "/excels/", clearedData).then((response) => {
      setexcelData(response.data);
    });
  };

  let sum1: number = 0;
  // Only sum rows 0-39 (exclude preview rows 40-49)
  for (let i = 0; i < 40; i++) {
    if (excelData[i]?.[1] == "") continue;
    sum1 += parseInt(excelData[i][1]);
  }

  const numRows = 40;
  const previewRows = 10;
  const rows0 = [
    <div
      key={-2}
      className="bg-red-300 border-gray-300 w-[15vw] border-[1px] font-extrabold"
    >
      Name
    </div>,
  ];
  const rows1 = [
    <div
      key={-1}
      className="bg-yellow-300 border-gray-300 w-[3.9vw] border-[0.5px] font-extrabold"
    >
      {sum1}
    </div>,
  ];

  // Rows 0-39: Main data (saved, copied, cleared)
  for (let i = 0; i < numRows; i++) {
    rows0.push(
      <input
        key={i}
        className="bg-[#d2fafc] border-gray-300 w-[15vw] border-[0.5px] font-extrabold"
        onChange={(e) => updateColumns(i, 0, e.target.value)}
        value={excelData[i]?.[0] || ""}
      />
    );
  }

  // Rows 40-49: Preview (saved, NOT copied, NOT cleared)
  for (let i = 40; i < 40 + previewRows; i++) {
    rows0.push(
      <input
        key={i}
        className="bg-[#faf2eb] border-gray-300 w-[15vw] border-[0.5px] font-extrabold"
        onChange={(e) => updateColumns(i, 0, e.target.value)}
        value={excelData[i]?.[0] || ""}
      />
    );
  }

  // Rows 0-39: Main data (saved, copied, cleared)
  for (let i = 0; i < numRows; i++) {
    rows1.push(
      <input
        key={i}
        className="bg-[#d2fafc] border-gray-300 w-[3.9vw] border-[0.5px] font-extrabold"
        onChange={(e) => updateColumns(i, 1, e.target.value)}
        value={excelData[i]?.[1] || ""}
      />
    );
  }

  // Rows 40-49: Preview (saved, NOT copied, NOT cleared)
  for (let i = 40; i < 40 + previewRows; i++) {
    rows1.push(
      <input
        key={i}
        className="bg-[#faf2eb] border-gray-300 w-[3.9vw] border-[0.5px] font-extrabold"
        onChange={(e) => updateColumns(i, 1, e.target.value)}
        value={excelData[i]?.[1] || ""}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2 w-full">
      <div className="flex gap-2 p-2 bg-gray-100 rounded">
        <button
          onClick={copyToExcel}
          className="bg-green-500 hover:bg-green-600 text-white px-4 py-2 rounded font-bold"
        >
          📋 Copy to Excel
        </button>
        <button
          onClick={clearMainData}
          className="bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded font-bold"
        >
          🗑️ Clear Data
        </button>
      </div>
      <div className="flex w-full">
        <div>{rows0}</div>
        <div>{rows1}</div>
      </div>
    </div>
  );
}

export default function LogData() {
  const [excelData, setexcelData] = useState<string[][]>([]);
  const [selectedDate, setselectedDate] = useState("");
  const currentDate = moment().format("YYYY-MM-DD");
  const [selectedID, setSelectedID] = useState<Set<string>>(new Set());
  const [showModal, setshowModal] = useState(false);
  const [selectedItem, setselectedItem] = useState<LogItem | null>(null);
  const [filteredLogData, setFilteredLogData] = useState<LogItem[]>([]);
  const dispatch = useAppDispatch();
  useEffect(() => {
    setselectedDate(currentDate);
    axios.get(ORIGIN + "/excels/").then((response) => {
      setexcelData(response.data);
    });
  }, [currentDate, dispatch]);

  const LogData: LogItem[] = useAppSelector((state) => state.logs.data);
  useEffect(() => {
    let new_data = LogData.filter((item) =>
      isBetween(selectedDate, selectedDate, item.id)
    );
    new_data = new_data.sort(
      (a: LogItem, b: LogItem) => parseInt(a.id) - parseInt(b.id)
    );
    setFilteredLogData(new_data);
  }, [LogData, selectedDate]);

  let grandMTtotal = 0;
  let grandFeeTotal = 0;
  let grandTotal = 0;

  const rowData = filteredLogData.map((item) => {
    let mtTotal = 0;
    for (const medicine of item.data.medicines) {
      mtTotal += medicine.price * medicine.multiplier;
    }
    const isConsidered = !selectedID.has(item.id);
    if (isConsidered) {
      // Only add if not present!
      grandMTtotal += mtTotal;
      grandFeeTotal += item.data.consultFee;
      grandTotal += item.data.consultFee + mtTotal;
    }
    return (
      <div
        key={item.id}
        className="grid grid-cols-5 gap-5 place-items-center hover:bg-slate-700 duration-200 cursor-pointer text-center"
        onClick={(e: React.MouseEvent<HTMLInputElement>) => {
          e.stopPropagation();
          setselectedItem(item);
          setshowModal(true);
        }}
      >
        <div
          title={item.data.patientName}
          className="text-yellow-300 text-[0.8em] uppercase truncate max-w-[200px]"
        >
          {item.data.patientName}
        </div>
        <div className="text-green-300 text-[1em]">{mtTotal}</div>
        <div className="text-yellow-300 text-[1em]">{item.data.consultFee}</div>
        <div className="text-green-300 text-[1em]">
          {item.data.consultFee + mtTotal}
        </div>
        <div
          className={`w-7 h-7 ${
            isConsidered ? "bg-[#bfefa7]" : "bg-[#e6a2d5]"
          }  rounded-sm`}
          onClick={(e: React.MouseEvent<HTMLInputElement>) => {
            e.stopPropagation();
            if (!isConsidered) {
              // Should be considered.
              setSelectedID((prev) => {
                const newSet = new Set(prev);
                newSet.delete(item.id);
                return newSet;
              });
            } else {
              // should not be considered.
              setSelectedID((prev) => new Set(prev).add(item.id));
            }
          }}
        />
      </div>
    );
  });
  return (
    <div className="h-[90vh] bg-black flex">
      <div className="w-[20vw] h-full overflow-y-auto borderize overflow-x-clip">
        {excelData.length > 0 && (
          <ExcelColumns excelData={excelData} setexcelData={setexcelData} />
        )}
      </div>
      {showModal && selectedItem && (
        <Modal
          selectedItem={selectedItem}
          setselectedItem={setselectedItem}
          setshowModal={setshowModal}
        />
      )}
      <div className="w-[80vw] h-full">
        <input
          type="date"
          value={selectedDate}
          min={"2023-03-30"}
          max={currentDate}
          onChange={(e) => setselectedDate(e.target.value)}
          className="my-2 px-5 py-2 rounded-xl text-[#00ff00] bg-[#212121]"
        />
        <div className="bg-slate-900 grid grid-cols-5 py-5 text-center">
          <div className="text-white">Name</div>
          <div className="text-white">MT Total</div>
          <div className="text-white">Fee</div>
          <div className="text-white">Grand Total</div>
          <div className="text-white">Select</div>
        </div>
        <div className="h-[60vh] overflow-y-auto flex flex-col gap-2">
          {rowData}
        </div>
        <div className="grid grid-cols-5 my-10 bg-slate-900 py-2 p-2 text-center">
          <div className="text-yellow-300 text-[1.2em]">Total</div>
          <div className="text-orange-300 text-[1.2em]">
            {grandMTtotal.toLocaleString("hi-in")}
          </div>
          <div className="text-orange-300 text-[1.2em]">
            {grandFeeTotal.toLocaleString("hi-in")}
          </div>
          <div className="text-orange-300 text-[1.2em]">
            {grandTotal.toLocaleString("hi-in")}
          </div>
        </div>
      </div>
    </div>
  );
}

interface ModalProps {
  selectedItem: LogItem;
  setselectedItem: setState<LogItem | null>;
  setshowModal: setState<boolean>;
}

function Modal({ selectedItem, setselectedItem, setshowModal }: ModalProps) {
  const [patientName, setPatientName] = useState(
    selectedItem.data.patientName || ""
  );
  const [isSavingName, setIsSavingName] = useState(false);

  let feeTotal = 0;
  let MTTotal = 0;
  let itemCount = 0;
  MTTotal = selectedItem.data.MTtotal;
  itemCount = selectedItem.data.itemCount;
  feeTotal = selectedItem.data.consultFee;

  const dispatch = useAppDispatch();

  function handleSavePatientName() {
    const trimmed = patientName.trim().toUpperCase();
    if (trimmed === "") {
      toast.error("Patient name cannot be empty!");
      return;
    }
    if (trimmed === selectedItem.data.patientName) return;

    setIsSavingName(true);
    const updatedItem: LogItem = {
      ...selectedItem,
      data: {
        ...selectedItem.data,
        patientName: trimmed,
      },
    };

    dispatch(updateLogItem(updatedItem))
      .unwrap()
      .then(() => {
        setselectedItem(updatedItem);
        toast.success("Patient name updated!");
      })
      .catch((err) => {
        toast.error(
          "Failed to update patient name: " + (err?.message || "Error")
        );
      })
      .finally(() => {
        setIsSavingName(false);
      });
  }

  function undoItem(logItem: LogItem, stockItem: StockLog) {
    const choice = prompt("Sure to undo? (y/n)");
    if (choice && choice.toLowerCase() !== "y") return;
    dispatch(updateStockCount({ items: [stockItem], type: "UNDO" })); // use UpdateMany since it re-uses code.

    const newlogItem = {
      ...logItem,
      data: {
        ...logItem.data, // Patient name doesn't change
        itemCount: logItem.data.itemCount - stockItem.multiplier,
        MTtotal: logItem.data.MTtotal - stockItem.price * stockItem.multiplier,
        medicines: logItem.data.medicines.filter(
          (item) => item.id != stockItem.id
        ),
      },
    };
    if (newlogItem.data.medicines.length == 0) {
      dispatch(deleteLogItem(newlogItem));
    } else {
      dispatch(updateLogItem(newlogItem));
    }
    setselectedItem(null);
    setshowModal(false);
  }
  const infoItems = selectedItem
    ? selectedItem.data.medicines.map((item: StockLog) => {
        return (
          <ModalInfoItem
            undoItem={undoItem}
            item={item}
            selectedItem={selectedItem}
          />
        );
      })
    : [];

  return (
    <>
      <div className="w-full h-full bg-[#000000a0] absolute flex justify-center items-center">
        <div className="bg-gray-800 h-[75%] w-[75%] rounded-lg flex flex-col justify-between overflow-hidden">
          <div className="bg-slate-900 rounded-t-lg">
            <div className="flex items-center justify-between px-6 py-3 border-b border-slate-700/60">
              <div className="flex items-center gap-3">
                <span className="text-white text-base font-bold">Patient:</span>
                <input
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      handleSavePatientName();
                    }
                  }}
                  className="bg-yellow-300 text-black text-lg font-bold px-3 py-1 rounded-md uppercase tracking-wide focus:outline-none focus:ring-2 focus:ring-amber-500"
                  placeholder="Patient Name"
                />
                <button
                  type="button"
                  onClick={handleSavePatientName}
                  disabled={
                    isSavingName ||
                    patientName.trim() === selectedItem.data.patientName
                  }
                  className={`px-4 py-1.5 rounded-md font-bold text-sm uppercase transition duration-150 ${
                    patientName.trim() !== selectedItem.data.patientName &&
                    patientName.trim() !== ""
                      ? "bg-green-600 hover:bg-green-500 text-white cursor-pointer active:scale-95"
                      : "bg-gray-700 text-gray-400 cursor-not-allowed"
                  }`}
                >
                  {isSavingName ? "Saving..." : "Save"}
                </button>
              </div>

              <div
                onClick={() => {
                  setselectedItem(null);
                  setshowModal(false);
                }}
                className="text-green-500 uppercase px-4 py-1.5 border-2 border-green-500 rounded-xl hover:bg-green-500 duration-200 hover:text-white text-center cursor-pointer font-bold text-sm"
              >
                Close
              </div>
            </div>

            <div className="grid grid-cols-4 place-items-center py-3 text-lg font-bold">
              <div className="text-orange-400 uppercase">
                Medicine Name
              </div>
              <div className="text-orange-400 uppercase">
                Multiplier
              </div>
              <div className="text-orange-400 uppercase">
                Price
              </div>
              <div className="text-orange-400 uppercase">
                Action
              </div>
            </div>
          </div>
          <div className="h-[45vh] overflow-y-auto flex flex-col gap-4 p-4">
            {infoItems}
          </div>
          <div className="grid grid-cols-4 place-items-center p-3 bg-slate-900 rounded-b-lg">
            <div className="text-orange-300 font-bold text-[1.1em] bg-slate-950 px-4 py-3 rounded-xl">
              Item Count: <span className="text-green-300">{itemCount}</span>
            </div>
            <div className="text-orange-300 font-bold text-[1.1em] bg-slate-950 px-4 py-3 rounded-xl">
              Fee Total: <span className="text-green-300">{feeTotal}</span>
            </div>
            <div className="text-orange-300 font-bold text-[1.1em] bg-slate-950 px-4 py-3 rounded-xl">
              MT Total: <span className="text-green-300">{MTTotal}</span>
            </div>
            <div className="text-orange-300 font-bold text-[1.1em] bg-slate-950 px-4 py-3 rounded-xl">
              Grand Total:{" "}
              <span className="text-green-300">{feeTotal + MTTotal}</span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

interface ModalInfoItemProps {
  item: StockLog;
  selectedItem: LogItem;
  undoItem: (logItem: LogItem, stockItem: StockLog) => void;
}
function ModalInfoItem({ item, selectedItem, undoItem }: ModalInfoItemProps) {
  return (
    <>
      <div
        key={item.id}
        className="grid grid-cols-4 duration-200 h-[8%] rounded-md cursor-pointer place-items-center"
      >
        <div title={item.name} className="text-yellow-300 text-md font-bold truncate max-w-full px-2">
          {item.name}
        </div>
        <div className="text-blue-400 text-[1.2em] font-bold">
          {item.multiplier}
        </div>
        <div className="text-green-400 text-[1.2em] font-bold">
          {item.price}
        </div>
        <div
          onClick={() => {
            undoItem(selectedItem, item);
          }}
          className="text-red-600 uppercase px-5 py-2 border-2 border-red-600 rounded-xl hover:bg-red-600 duration-200 hover:text-black text-center cursor-pointer"
        >
          undo
        </div>
      </div>
    </>
  );
}
