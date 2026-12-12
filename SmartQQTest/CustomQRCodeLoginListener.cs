using java.lang;
using net.mamoe.mirai;
using net.mamoe.mirai.auth;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace SmartQQTest
{
    public class CustomQRCodeLoginListener : QRCodeLoginListener
    {
        QRCodeForm qrcodeForm;

        public CustomQRCodeLoginListener(Bot bot)
        {
        }


        public int getQrCodeEcLevel()
        {
            return QRCodeLoginListener.__DefaultMethods.getQrCodeEcLevel(this);
        }

        public int getQrCodeMargin()
        {
            return QRCodeLoginListener.__DefaultMethods.getQrCodeMargin(this); 
        }

        public int getQrCodeSize()
        {
            return QRCodeLoginListener.__DefaultMethods.getQrCodeSize(this); 
        }

        public long getQrCodeStateUpdateInterval()
        {
            return QRCodeLoginListener.__DefaultMethods.getQrCodeStateUpdateInterval(this); 
        }

        public void onCompleted()
        {
            if (qrcodeForm != null)
            {
                if (qrcodeForm.InvokeRequired)
                {
                    qrcodeForm.Invoke(new EventHandler(delegate
                    {// 这里面就是访问控件相关的代码了
                        qrcodeForm.Close();
                    }));
                }
                else
                {
                    qrcodeForm.Close();
                }

              
            }
            //throw new NotImplementedException();
            QRCodeLoginListener.__DefaultMethods.onCompleted(this);

   
        }

        public void onFetchQRCode(Bot b, byte[] barr)
        {
            //throw new NotImplementedException();


            // qrcodeForm.Show();


            Task.Run(() =>
            {
                /*qrcodeForm*/ = new QRCodeForm();
                qrcodeForm.ShowQrCode(barr);

            });

            //qrcodeForm.ShowQrCode(barr);
        }




        public void onIntervalLoop()
        {

            QRCodeLoginListener.__DefaultMethods.onIntervalLoop(this);
            //throw new NotImplementedException();
        }

        public void onStateChanged(Bot b, QRCodeLoginListener.State qrclls)
        {
            //throw new NotImplementedException();

            if (qrclls == QRCodeLoginListener.State.WAITING_FOR_SCAN)
            {
                Console.WriteLine("等待扫描二维码中");

            }
            else if (qrclls == QRCodeLoginListener.State.WAITING_FOR_CONFIRM)
            {
                Console.WriteLine("扫描完成，请在手机 QQ 确认登录");

            }
            else if (qrclls == QRCodeLoginListener.State.CANCELLED)
            {
                Console.WriteLine("已取消登录，将会重新获取二维码");

            }
            else if (qrclls == QRCodeLoginListener.State.TIMEOUT)
            {
                Console.WriteLine("扫描超时，将会重新获取二维码");

            }
            else if (qrclls == QRCodeLoginListener.State.CONFIRMED)
            {
                Console.WriteLine("已确认登录");
            }
        }
    }
}
