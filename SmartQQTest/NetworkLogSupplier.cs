using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using net.mamoe.mirai.@event;
using net.mamoe.mirai.network;

namespace SmartQQTest
{
    public class NetworkLogSupplier : kotlin.jvm.functions.Function1
    {
        public object invoke(object obj)
        {

            // NetworkHandler qqAndroidBotNetworkHandler = (QQAndroidBotNetworkHandler)obj;
            //Console.WriteLine(qqAndroidBotNetworkHandler.toString());
            // return qqAndroidBotNetworkHandler.getLogger();

            return obj;
        }
    }
}
