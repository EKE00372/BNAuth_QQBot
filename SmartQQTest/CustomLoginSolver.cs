using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
//using net.mamoe.mirai;
//using net.mamoe.mirai.utils;
//using kotlin.coroutines;
//using net.mamoe.mirai.auth;
using System.Windows.Forms;

namespace SmartQQTest
{
    public class CustomLoginSolver : LoginSolver
    {

        public override bool isSliderCaptchaSupported()
        {
            return true;
        }

        public override object onSolvePicCaptcha(Bot b, byte[] barr, Continuation c)
        {

            ValidateForm validateForm = new ValidateForm(barr);
            DialogResult dr = validateForm.ShowDialog();
            if (dr == DialogResult.OK)
            {
                return validateForm.InputText;
            }
            else
            {
                return Console.ReadLine();
            }

        }
        public override object onSolveSliderCaptcha(Bot b, string url, Continuation c)
        {
            // System.Diagnostics.Process.Start(url);

            Console.WriteLine(url);

            //string ticket = Console.ReadLine();

            //Console.WriteLine(ticket);

            //return ticket;

             string ticket =  "";


            Selenium selenium = new Selenium(url);

            if (selenium.ShowDialog() == DialogResult.OK)
            {

                ticket = selenium.Ticket;


                return ticket;
            }
            else
            {
                ticket = Console.ReadLine();

                Console.WriteLine(ticket);

                return ticket;
            }


        }
        public override object onSolveUnsafeDeviceLoginVerify(Bot b, string url, Continuation c)
        {


            //System.Diagnostics.Process.Start(url);

            UnsafeDevice unsafeDevice = new UnsafeDevice(url);


            if (unsafeDevice.ShowDialog() == DialogResult.OK)
            {
                return "\r\n";
            }
            else
            {
                return Console.ReadLine();
            }

        }

        public override QRCodeLoginListener createQRCodeLoginListener(Bot bot)
        {
            return new CustomQRCodeLoginListener(bot);
        }

    }
}
